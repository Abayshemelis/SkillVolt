import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import { prepareTextForSpeech } from "../utils/speechText";

const LOCALE_MAP = {
  en: "en-US",
  am: "am-ET",
};

function findBestVoice(languageCode) {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices?.length) return null;

  const locale = (LOCALE_MAP[languageCode] || "en-US").toLowerCase();
  const langPrefix = locale.split("-")[0];

  const exact = voices.find((v) => v.lang?.toLowerCase() === locale);
  if (exact) return exact;

  const prefixMatch = voices.find((v) =>
    v.lang?.toLowerCase().startsWith(`${langPrefix}-`)
  );
  if (prefixMatch) return prefixMatch;

  if (languageCode === "am") {
    const ethio = voices.find(
      (v) =>
        /amharic|ethiopic|ethiopia|አማርኛ/i.test(v.name || "") ||
        /am[-_]?et/i.test(v.lang || "")
    );
    if (ethio) return ethio;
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

export function useSpeech(languageCode) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [speechError, setSpeechError] = useState("");
  const [speakingId, setSpeakingId] = useState(null);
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
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setSpeakingId(null);
  }, [ttsSupported]);

  const playServerTts = useCallback(
    async (id, text) => {
      try {
        setSpeakingId(id);
        const res = await fetch("/api/v1/assistant/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, language: languageCode }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || `TTS HTTP ${res.status}`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => stopAudio();
        audio.onerror = () => {
          stopAudio();
          setSpeechError(
            languageCode === "am"
              ? "የድምጽ ማጫወት አልተሳካም። እባክዎ ማብራሪያውን በጽሑፍ ያንብቡ።"
              : "Audio playback failed. Please read the text explanation."
          );
        };
        await audio.play();
      } catch (err) {
        stopAudio();
        setSpeechError(
          languageCode === "am"
            ? "የድምጽ ማጫወት አልተሳካም። እባክዎ ማብራሪያውን በጽሑፍ ያንብቡ።"
            : err?.message || "Audio playback is unavailable right now. Please read the text explanation."
        );
      }
    },
    [languageCode, stopAudio]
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

      const voices = ttsSupported ? window.speechSynthesis.getVoices() : [];
      const preferred = ttsSupported ? findBestVoice(languageCode) : null;
      const canUseBrowserTts =
        ttsSupported &&
        voices.length > 0 &&
        (languageCode === "en" || Boolean(preferred));

      if (!canUseBrowserTts) {
        playServerTts(id, text);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = LOCALE_MAP[languageCode] || "en-US";
      utterance.rate = languageCode === "am" ? 0.9 : 0.96;
      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang || utterance.lang;
      }

      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => {
        setSpeakingId(null);
        playServerTts(id, text);
      };
      setSpeakingId(id);
      setTimeout(() => {
        window.speechSynthesis.resume?.();
        window.speechSynthesis.speak(utterance);
      }, 40);
    },
    [languageCode, playServerTts, speakingId, stopAudio, ttsSupported]
  );

  return {
    sttSupported,
    ttsSupported,
    isListening,
    transcript,
    speechError,
    setSpeechError,
    speakingId,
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
