import { useCallback, useEffect, useRef, useState } from "react";
import { api, getCsrfToken, getOrCreateSessionId } from "../services/api";
import { prepareTextForSpeech } from "../utils/speechText";

const LOCALE_MAP = {
  en: "en-US",
  am: "am-ET",
  om: "om-ET",
  ti: "ti-ET",
  sid: "sid-ET",
  so: "so-SO",
};

const ETHIOPIAN_LANGUAGES = new Set(["am", "om", "ti", "sid", "so"]);

const LANGUAGE_VOICE_NAME_PATTERNS = {
  am: /amharic|ethiopic|ethiopia|አማርኛ/i,
  om: /oromo|afaan\s*orom/i,
  ti: /tigrinya|tigrigna|ትግርኛ/i,
  sid: /sidam/i,
  so: /somali|soomaali/i,
};

function findBestVoice(languageCode) {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    return null;
  }
  const targetLocale = LOCALE_MAP[languageCode];
  if (!targetLocale) {
    // Never silently fall back to an English voice for unmapped languages
    return null;
  }

  const voices = window.speechSynthesis.getVoices();
  if (!voices?.length) return null;

  const locale = targetLocale.toLowerCase();
  const langPrefix = locale.split("-")[0];

  const pickMatch = (predicate) =>
    voices.find((v) => v.localService && predicate(v)) || voices.find(predicate) || null;

  const exact = pickMatch((v) => v.lang?.toLowerCase() === locale);
  if (exact) return exact;

  const prefixMatch = pickMatch((v) => {
    const vLang = (v.lang || "").toLowerCase();
    return vLang === langPrefix || vLang.startsWith(`${langPrefix}-`) || vLang.startsWith(`${langPrefix}_`);
  });
  if (prefixMatch) return prefixMatch;

  const namePattern = LANGUAGE_VOICE_NAME_PATTERNS[languageCode];
  if (namePattern) {
    const byName = pickMatch((v) => namePattern.test(v.name || ""));
    if (byName) return byName;
  }

  return null;
}

function pickRecorderMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function splitSpeechChunks(text, firstMax = 135, nextMax = 550, singleShotMax = 380) {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= singleShotMax) return [normalized];

  const rawParts = normalized
    .split(/(?<=[.!?።፧\n])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const units = rawParts.length > 0 ? rawParts : [normalized];

  const chunks = [];
  let current = "";
  const currentLimit = () => (chunks.length === 0 ? firstMax : nextMax);

  const pushLongUnit = (unit) => {
    const subParts =
      chunks.length === 0 && unit.length > firstMax
        ? unit
            .split(/(?<=[,;፣፤:])\s+/)
            .map((p) => p.trim())
            .filter(Boolean)
        : [unit];
    const tokens =
      subParts.length > 1 && subParts.every((p) => p.length <= firstMax)
        ? subParts
        : unit.split(" ");
    let buf = "";
    for (const part of tokens) {
      const limit = currentLimit();
      const next = buf ? `${buf} ${part}` : part;
      if (next.length <= limit) {
        buf = next;
      } else {
        if (buf) chunks.push(buf);
        buf = part;
      }
    }
    if (buf) current = buf;
  };

  for (const unit of units) {
    const limit = currentLimit();
    if (!current && unit.length > limit) {
      pushLongUnit(unit);
      continue;
    }
    const candidate = current ? `${current} ${unit}` : unit;
    if (candidate.length <= limit) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      if (unit.length > currentLimit()) {
        current = "";
        pushLongUnit(unit);
      } else {
        current = unit;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function useSpeech(languageCode) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [speechError, setSpeechError] = useState("");
  const [speakingId, setSpeakingId] = useState(null);
  const [audioLoadingId, setAudioLoadingId] = useState(null);
  const [amharicVoiceAvailable, setAmharicVoiceAvailable] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState("");
  const [serverAsrEnabled, setServerAsrEnabled] = useState(languageCode === "am");
  const [isTranscribing, setIsTranscribing] = useState(false);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const onAudioReadyRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const playbackTokenRef = useRef(0);
  const ttsAbortRef = useRef(null);
  const ttsCacheRef = useRef(new Map());
  const ttsInFlightRef = useRef(new Map());

  const SpeechRecognitionAPI =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const mediaRecorderSupported =
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia;

  const sttSupported = mediaRecorderSupported || Boolean(SpeechRecognitionAPI);

  const ttsSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const useServerAsr = serverAsrEnabled && mediaRecorderSupported;

  const refreshVoiceCapability = useCallback(() => {
    if (!ttsSupported) {
      setAmharicVoiceAvailable(false);
      return;
    }
    setAmharicVoiceAvailable(Boolean(findBestVoice("am")));
  }, [ttsSupported]);

  useEffect(() => {
    let cancelled = false;
    api
      .getSpeechCapabilities(languageCode)
      .then((caps) => {
        if (cancelled) return;
        setServerAsrEnabled(Boolean(caps.server_asr_enabled));
      })
      .catch(() => {
        if (!cancelled) {
          setServerAsrEnabled(languageCode === "am");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [languageCode]);

  useEffect(() => {
    refreshVoiceCapability();
    if (!ttsSupported) return undefined;
    const handler = () => refreshVoiceCapability();
    window.speechSynthesis.addEventListener?.("voiceschanged", handler);
    const timer = setTimeout(refreshVoiceCapability, 400);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", handler);
      clearTimeout(timer);
    };
  }, [refreshVoiceCapability, ttsSupported]);

  useEffect(() => {
    if (languageCode === "am") {
      if (useServerAsr) {
        setVoiceNotice(
          "አማርኛ ድምጽ በSkillVolt Ethio-ASR ይሰራል። ማይክሮፎኑን ይጫኑ፣ ይናገሩ፣ እንደገና ይጫኑ። ጽሑፍ ሁልጊዜ ይሰራል።"
        );
      } else if (!sttSupported) {
        setVoiceNotice(
          "የአማርኛ ድምጽ ግብዓት በዚህ አሳሽ አይደገፍም። እባክዎ ጥያቄዎን በጽሑፍ ይጻፉ።"
        );
      } else {
        setVoiceNotice(
          "የአገልጋይ ASR ገና አልተጫነም ወይም አይገኝም። አሳሽ ድምጽ ወይም ጽሑፍ ይጠቀሙ።"
        );
      }
    } else {
      setVoiceNotice("");
    }
  }, [languageCode, useServerAsr, sttSupported]);

  const cleanupMedia = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    chunksRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      cleanupMedia();
      if (ttsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupMedia, ttsSupported]);

  const startBrowserListening = useCallback(
    (onFinalTranscript) => {
      if (!SpeechRecognitionAPI) {
        setSpeechError(
          languageCode === "am"
            ? "የድምጽ ግብዓት በዚህ አሳሽ አይደገፍም። እባክዎ ጥያቄዎን በጽሑፍ ይጻፉ።"
            : "Voice input is not supported in this browser. Please type your question below."
        );
        return;
      }
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang =
          languageCode === "am" ? "am-ET" : LOCALE_MAP[languageCode] || "en-US";
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 3;

        recognition.onstart = () => {
          setIsListening(true);
          setTranscript("");
        };

        recognition.onresult = (event) => {
          let combined = "";
          let isFinal = false;
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            combined += event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              isFinal = true;
            }
          }
          setTranscript(combined.trim());
          if (isFinal && combined.trim() && onFinalTranscript) {
            api.trackEvent("SpeechToTextUsed", "speech_to_text", languageCode, {
              provider: "browser",
            });
            onFinalTranscript(combined.trim());
          }
        };

        recognition.onerror = (event) => {
          setIsListening(false);
          if (event.error === "not-allowed") {
            setSpeechError(
              languageCode === "am"
                ? "የማይክሮፎን ፍቃድ ተከልክሏል። ፍቃድ ይስጡ ወይም ጥያቄዎን በጽሑፍ ይጻፉ።"
                : "Microphone permission was denied. Please allow microphone access or type your question."
            );
          } else if (event.error === "no-speech") {
            setSpeechError(
              languageCode === "am"
                ? "ድምጽ አልተገኘም። እንደገና ይሞክሩ ወይም በጽሑፍ ይጻፉ።"
                : "No speech detected. Please try speaking again or type your question."
            );
          } else if (event.error === "network") {
            setSpeechError(
              languageCode === "am"
                ? "የአሳሹ የድምጽ አገልግሎት ኔትወርክ አልተገኘም። እባክዎ ጥያቄዎን በጽሑፍ ይጻፉ።"
                : "Browser speech recognition service is unreachable (network error). Please try recording again or type your question."
            );
          } else {
            setSpeechError(
              languageCode === "am"
                ? `የንግግር መለያ አልተሳካም (${event.error})። ጥያቄዎን በጽሑፍ መጠቀም ይችላሉ።`
                : `Speech recognition could not process audio (${event.error}). You can type your question instead.`
            );
          }
        };

        recognition.onend = () => setIsListening(false);
        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setIsListening(false);
        setSpeechError(
          languageCode === "am"
            ? "ማይክሮፎን ማስጀመር አልተቻለም። እባክዎ በጽሑፍ ይጻፉ።"
            : "Could not start microphone. Please type your question."
        );
      }
    },
    [SpeechRecognitionAPI, languageCode]
  );

  const startServerRecording = useCallback(
    async (onAudioBlob) => {
      onAudioReadyRef.current = onAudioBlob;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const mimeType = pickRecorderMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        chunksRef.current = [];

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const type = recorder.mimeType || mimeType || "audio/webm";
          const blob = new Blob(chunksRef.current, { type });
          chunksRef.current = [];
          if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;
          }
          setIsListening(false);
          if (blob.size < 256) {
            setSpeechError(
              "ድምጽ አልተቀዳም። እባክዎ እንደገና ይሞክሩ ወይም በጽሑፍ ይጻፉ።"
            );
            return;
          }
          if (onAudioReadyRef.current) {
            onAudioReadyRef.current(blob);
          }
        };

        recorder.onerror = () => {
          setIsListening(false);
          setSpeechError("የድምጽ ቅጂ አልተሳካም። እባክዎ በጽሑፍ ይጻፉ።");
          cleanupMedia();
        };

        mediaRecorderRef.current = recorder;
        recorder.start();
        setIsListening(true);
        setTranscript("");
        setSpeechError("");
      } catch {
        setIsListening(false);
        setSpeechError(
          "የማይክሮፎን ፍቃድ ተከልክሏል ወይም አልተገኘም። ፍቃድ ይስጡ ወይም በጽሑፍ ይጻፉ።"
        );
      }
    },
    [cleanupMedia]
  );

  const startListening = useCallback(
    (onResult) => {
      setSpeechError("");
      if (useServerAsr) {
        // onResult receives either transcript string (browser) or we pass audio via dedicated callback
        // LearningInterface will pass handleServerAudio when using server mode
        return startServerRecording(onResult);
      }
      return startBrowserListening(onResult);
    },
    [useServerAsr, startServerRecording, startBrowserListening]
  );

  const stopListening = useCallback(() => {
    if (useServerAsr && mediaRecorderRef.current) {
      if (mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsListening(false);
  }, [useServerAsr]);

  const stopAudio = useCallback(() => {
    playbackTokenRef.current += 1;
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setAudioLoadingId(null);
    setSpeakingId(null);
  }, [ttsSupported]);

  const fetchChunkBlob = useCallback(
    (chunkText, { signal = null, logUsage = false } = {}) => {
      const cacheKey = `${languageCode}:${chunkText}`;
      const cached = ttsCacheRef.current.get(cacheKey);
      if (cached) return Promise.resolve(cached);

      const inFlight = ttsInFlightRef.current.get(cacheKey);
      if (inFlight) return inFlight;

      const headers = { "Content-Type": "application/json" };
      const csrf = getCsrfToken();
      const sessionId = getOrCreateSessionId();
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (sessionId) headers["X-Session-Id"] = sessionId;

      const promise = (async () => {
        const res = await fetch("/api/v1/assistant/tts", {
          method: "POST",
          headers,
          credentials: "include",
          signal,
          body: JSON.stringify({
            text: chunkText,
            language: languageCode,
            log_usage: Boolean(logUsage),
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || `TTS HTTP ${res.status}`);
        }
        const blob = await res.blob();
        const cache = ttsCacheRef.current;
        cache.set(cacheKey, blob);
        if (cache.size > 40) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey !== undefined) cache.delete(oldestKey);
        }
        return blob;
      })().finally(() => {
        if (ttsInFlightRef.current.get(cacheKey) === promise) {
          ttsInFlightRef.current.delete(cacheKey);
        }
      });

      ttsInFlightRef.current.set(cacheKey, promise);
      return promise;
    },
    [languageCode]
  );

  const playServerTts = useCallback(
    async (id, text, nativeBrowserFallback = null) => {
      const token = playbackTokenRef.current + 1;
      playbackTokenRef.current = token;
      const controller = new AbortController();
      ttsAbortRef.current = controller;

      try {
        setSpeakingId(id);
        setAudioLoadingId(id);

        const chunks = splitSpeechChunks(text);
        if (chunks.length === 0) {
          stopAudio();
          return;
        }

        const chunkPromises = new Array(chunks.length);
        const ensureChunk = (idx) => {
          if (idx >= chunks.length) return null;
          if (!chunkPromises[idx]) {
            chunkPromises[idx] = fetchChunkBlob(chunks[idx], {
              signal: controller.signal,
              logUsage: idx === 0,
            });
          }
          return chunkPromises[idx];
        };

        // Fetch ONLY Chunk 0 immediately so Render Free CPU & bandwidth aren't split across concurrent jobs.
        // Prefetch the next single chunk once Chunk 0 starts playing.
        ensureChunk(0);

        for (let idx = 0; idx < chunks.length; idx += 1) {
          if (playbackTokenRef.current !== token) return;

          const blob = await ensureChunk(idx);
          if (playbackTokenRef.current !== token) return;

          if (idx + 1 < chunks.length) ensureChunk(idx + 1);

          if (idx === 0) {
            setAudioLoadingId(null);
          }

          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          const audio = new Audio(url);
          audioRef.current = audio;

          try {
            await new Promise((resolve, reject) => {
              audio.onended = () => resolve();
              audio.onerror = () => reject(new Error("Audio playback failed."));
              audio.play().catch(reject);
            });
          } finally {
            if (audioRef.current === audio) {
              audio.onended = null;
              audio.onerror = null;
              audioRef.current = null;
            }
            if (audioUrlRef.current === url) {
              URL.revokeObjectURL(url);
              audioUrlRef.current = null;
            }
          }
        }

        if (playbackTokenRef.current === token) {
          stopAudio();
        }
      } catch (err) {
        if (err?.name === "AbortError" || playbackTokenRef.current !== token) {
          return;
        }
        stopAudio();
        if (nativeBrowserFallback) {
          nativeBrowserFallback();
          return;
        }
        setSpeechError(
          err?.message ||
            (languageCode === "am"
              ? "የድምጽ ማጫወት አልተሳካም። እባክዎ ማብራሪያውን በጽሑፍ ያንብቡ።"
              : "Native voice playback is unavailable right now. Please read the text explanation.")
        );
      }
    },
    [fetchChunkBlob, languageCode, stopAudio]
  );

  const speakWithBrowserVoice = useCallback(
    (id, text, preferredVoice, allowServerFallback = true) => {
      if (!ttsSupported || !preferredVoice) return false;
      const token = playbackTokenRef.current + 1;
      playbackTokenRef.current = token;

      const sentenceChunks = splitSpeechChunks(text, 220, 220, 220);
      if (sentenceChunks.length === 0) return false;

      setSpeakingId(id);
      api.trackEvent("TextToSpeechUsed", "text_to_speech", languageCode, {
        provider: "browser",
      });

      const speakNext = (idx) => {
        if (playbackTokenRef.current !== token) return;
        if (idx >= sentenceChunks.length) {
          setSpeakingId(null);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(sentenceChunks[idx]);
        utterance.lang = preferredVoice.lang || LOCALE_MAP[languageCode] || "en-US";
        utterance.voice = preferredVoice;
        utterance.rate = languageCode === "en" ? 0.96 : 0.92;
        utterance.onend = () => speakNext(idx + 1);
        utterance.onerror = () => {
          if (playbackTokenRef.current !== token) return;
          setSpeakingId(null);
          if (allowServerFallback) {
            playServerTts(id, text);
          } else {
            setSpeechError("Native browser voice playback failed. Please read the text explanation.");
          }
        };
        window.speechSynthesis.resume?.();
        window.speechSynthesis.speak(utterance);
      };

      setTimeout(() => speakNext(0), 20);
      return true;
    },
    [languageCode, playServerTts, ttsSupported]
  );

  const speak = useCallback(
    (id, rawText) => {
      if (speakingId === id) {
        stopAudio();
        return;
      }
      stopAudio();
      setSpeechError("");

      const text = prepareTextForSpeech(rawText, languageCode);
      if (!text) return;

      const preferredNativeVoice = ttsSupported ? findBestVoice(languageCode) : null;

      // For Ethiopian / local languages, always use native server TTS (Addis AI / Edge / MMS-TTS)
      // first, and NEVER fall back to an English voice.
      if (ETHIOPIAN_LANGUAGES.has(languageCode)) {
        const nativeFallback = preferredNativeVoice
          ? () => speakWithBrowserVoice(id, text, preferredNativeVoice, false)
          : null;
        playServerTts(id, text, nativeFallback);
        return;
      }

      // English: use verified native English browser voice when available, otherwise Edge TTS on server
      if (preferredNativeVoice) {
        speakWithBrowserVoice(id, text, preferredNativeVoice, true);
        return;
      }
      playServerTts(id, text);
    },
    [languageCode, playServerTts, speakWithBrowserVoice, speakingId, stopAudio, ttsSupported]
  );

  return {
    sttSupported,
    ttsSupported,
    isListening,
    transcript,
    speechError,
    setSpeechError,
    speakingId,
    audioLoadingId,
    startListening,
    stopListening,
    speak,
    amharicVoiceAvailable,
    voiceNotice,
    voiceExperimental: languageCode === "am",
    useServerAsr,
    isTranscribing,
    setIsTranscribing,
    setTranscript,
  };
}
