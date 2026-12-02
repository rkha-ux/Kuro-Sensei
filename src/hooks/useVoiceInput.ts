"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { InputMode, SttLanguage } from "@/lib/types";

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface VoiceSubmission {
  transcript: string;
  audioBase64?: string;
  audioMimeType?: string;
}

interface UseVoiceInputOptions {
  mode: InputMode;
  language: SttLanguage;
  paused: boolean; // true while Kuro is speaking or thinking
  onSubmit: (submission: VoiceSubmission) => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function useVoiceInput({
  mode,
  language,
  paused,
  onSubmit,
}: UseVoiceInputOptions) {
  const [isListening, setIsListening] = useState(false);
  const [jarvisArmed, setJarvisArmed] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [sttSupported, setSttSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timeDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const finalBufferRef = useRef("");
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSubmitRef = useRef(onSubmit);
  const pausedRef = useRef(paused);
  const jarvisArmedRef = useRef(jarvisArmed);
  const modeRef = useRef(mode);

  onSubmitRef.current = onSubmit;
  pausedRef.current = paused;
  jarvisArmedRef.current = jarvisArmed;
  modeRef.current = mode;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    if (!w.SpeechRecognition && !w.webkitSpeechRecognition) {
      setSttSupported(false);
    }
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const ensureMicAnalyser = useCallback(async () => {
    if (streamRef.current && analyserRef.current) {
      if (audioCtxRef.current?.state === "suspended") {
        await audioCtxRef.current.resume().catch(() => {});
      }
      return streamRef.current;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new Ctx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.7;
    source.connect(analyser);

    streamRef.current = stream;
    audioCtxRef.current = ctx;
    analyserRef.current = analyser;
    timeDataRef.current = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    return stream;
  }, []);

  const releaseMic = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  const flushTranscript = useCallback(() => {
    clearSilenceTimer();
    const text = finalBufferRef.current.trim();
    finalBufferRef.current = "";
    setInterimTranscript("");
    if (text) {
      onSubmitRef.current({ transcript: text });
    }
  }, [clearSilenceTimer]);

  const stopRecognitionOnly = useCallback(() => {
    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, [clearSilenceTimer]);

  const startSpeechRecognition = useCallback(async () => {
    setError(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;

    try {
      await ensureMicAnalyser();
    } catch {
      setError("Microphone access was denied. Please allow mic permissions.");
      setJarvisArmed(false);
      return;
    }

    if (!SpeechRec) {
      setError(
        "Web Speech API is unavailable in this browser. Switch to Acoustic Audio mode or type below."
      );
      return;
    }

    stopRecognitionOnly();
    finalBufferRef.current = "";
    setInterimTranscript("");

    const rec = new SpeechRec();
    rec.lang = language === "en-US" ? "en-US" : "ja-JP";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event) => {
      if (pausedRef.current) return;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript || "";
        if (res.isFinal) {
          finalBufferRef.current += (finalBufferRef.current ? " " : "") + text;
        } else {
          interim += text;
        }
      }
      const combined = (finalBufferRef.current + " " + interim).trim();
      setInterimTranscript(combined);

      // In Hands-Free Jarvis mode, auto-submit after a short natural pause
      if (modeRef.current === "jarvis" && finalBufferRef.current.trim()) {
        clearSilenceTimer();
        silenceTimerRef.current = setTimeout(() => {
          flushTranscript();
        }, 550);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === "no-speech" || ev.error === "aborted") return;
      if (ev.error === "not-allowed") {
        setError("Microphone permission blocked.");
        setJarvisArmed(false);
      } else {
        setError(`Speech recognition notice: ${ev.error}`);
      }
    };

    rec.onend = () => {
      setIsListening(false);
      if (
        modeRef.current === "jarvis" &&
        jarvisArmedRef.current &&
        !pausedRef.current
      ) {
        // Seamlessly keep listening in hands-free mode
        setTimeout(() => {
          if (jarvisArmedRef.current && !pausedRef.current) {
            startSpeechRecognition().catch(() => {});
          }
        }, 220);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  }, [
    clearSilenceTimer,
    ensureMicAnalyser,
    flushTranscript,
    language,
    stopRecognitionOnly,
  ]);

  const startAcousticRecording = useCallback(async () => {
    setError(null);
    try {
      const stream = await ensureMicAnalyser();
      audioChunksRef.current = [];
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
      setInterimTranscript("Recording audio for Gemini pronunciation analysis…");
    } catch {
      setError("Could not start microphone recording.");
      setIsListening(false);
    }
  }, [ensureMicAnalyser]);

  const stopAcousticRecording = useCallback(async () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      setIsListening(false);
      setInterimTranscript("");
      return;
    }

    await new Promise<void>((resolve) => {
      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];
        setIsListening(false);
        setInterimTranscript("");

        if (blob.size > 1200) {
          const base64 = await blobToBase64(blob);
          onSubmitRef.current({
            transcript: "",
            audioBase64: base64,
            audioMimeType: mimeType.split(";")[0],
          });
        }
        resolve();
      };
      recorder.stop();
    });
  }, []);

  // Auto-pause / resume in Hands-Free Jarvis mode when Kuro speaks or thinks
  useEffect(() => {
    if (mode !== "jarvis") {
      setJarvisArmed(false);
      return;
    }
    if (!jarvisArmed) return;

    if (paused) {
      stopRecognitionOnly();
    } else {
      const t = setTimeout(() => {
        if (jarvisArmedRef.current && !pausedRef.current) {
          startSpeechRecognition().catch(() => {});
        }
      }, 260);
      return () => clearTimeout(t);
    }
  }, [jarvisArmed, mode, paused, startSpeechRecognition, stopRecognitionOnly]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecognitionOnly();
      releaseMic();
    };
  }, [releaseMic, stopRecognitionOnly]);

  const toggleJarvis = useCallback(() => {
    if (jarvisArmed) {
      setJarvisArmed(false);
      stopRecognitionOnly();
      releaseMic();
      setInterimTranscript("");
    } else {
      setJarvisArmed(true);
      if (!pausedRef.current) {
        startSpeechRecognition().catch(() => {});
      }
    }
  }, [jarvisArmed, releaseMic, startSpeechRecognition, stopRecognitionOnly]);

  const startManualCapture = useCallback(() => {
    if (mode === "audio") {
      startAcousticRecording().catch(() => {});
    } else {
      startSpeechRecognition().catch(() => {});
    }
  }, [mode, startAcousticRecording, startSpeechRecognition]);

  const stopManualCapture = useCallback(() => {
    if (mode === "audio") {
      stopAcousticRecording().catch(() => {});
    } else {
      stopRecognitionOnly();
      // Give final transcript a tiny moment if still pending
      setTimeout(() => {
        flushTranscript();
      }, 120);
    }
  }, [flushTranscript, mode, stopAcousticRecording, stopRecognitionOnly]);

  const getInputLevel = useCallback((): number => {
    if (!analyserRef.current || !timeDataRef.current || !isListening) return 0;
    analyserRef.current.getByteTimeDomainData(timeDataRef.current);
    let sumSq = 0;
    const data = timeDataRef.current;
    for (let i = 0; i < data.length; i++) {
      const norm = (data[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / data.length);
    return Math.min(1, rms * 3.4);
  }, [isListening]);

  return {
    isListening,
    jarvisArmed,
    interimTranscript,
    sttSupported,
    error,
    toggleJarvis,
    startManualCapture,
    stopManualCapture,
    getInputLevel,
  };
}
