import { useCallback, useEffect, useRef, useState } from "react";

const LOCALE_MAP = {
  en: "en-US",
  am: "am-ET",
};

export function useSpeech(languageCode) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [speechError, setSpeechError] = useState("");
  const [speakingId, setSpeakingId] = useState(null);
  const recognitionRef = useRef(null);

  const SpeechRecognitionAPI =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const sttSupported = Boolean(SpeechRecognitionAPI);
  const ttsSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      if (ttsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ttsSupported]);

  const startListening = useCallback(
    (onFinalTranscript) => {
      setSpeechError("");
      if (!SpeechRecognitionAPI) {
        setSpeechError(
          "Voice input is not supported in this browser. Please type your question below."
        );
        return;
      }
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang = LOCALE_MAP[languageCode] || "en-US";
        recognition.interimResults = true;
        recognition.continuous = false;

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
              "Microphone permission was denied. Please allow microphone access or type your question."
            );
          } else if (event.error === "no-speech") {
            setSpeechError("No speech detected. Please try speaking again or type your question.");
          } else {
            setSpeechError(
              `Speech recognition could not process audio (${event.error}). You can type your question instead.`
            );
          }
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setIsListening(false);
        setSpeechError("Could not start microphone. Please type your question.");
      }
    },
    [SpeechRecognitionAPI, languageCode]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsListening(false);
  }, []);

  const speak = useCallback(
    (id, text) => {
      if (!ttsSupported) {
        setSpeechError("Audio playback is not supported in this browser.");
        return;
      }
      if (speakingId === id) {
        window.speechSynthesis.cancel();
        setSpeakingId(null);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = LOCALE_MAP[languageCode] || "en-US";
      utterance.rate = 0.96;
      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => setSpeakingId(null);
      setSpeakingId(id);
      window.speechSynthesis.speak(utterance);
    },
    [languageCode, speakingId, ttsSupported]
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
  };
}

