"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* Records the learner reading a passage aloud: Web Speech recognition in ja-JP for the words,
   and a Web Audio analyser on the mic for the live level bars. */

interface RecResultAlt {
  transcript: string;
}
interface RecResult {
  isFinal: boolean;
  0: RecResultAlt;
}
interface RecEvent {
  resultIndex: number;
  results: { length: number; [i: number]: RecResult };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

export type ReadAloudState = "idle" | "starting" | "listening" | "unsupported" | "denied" | "error";

export interface ReadAloudTake {
  transcript: string;
  durationMs: number | null;
  longPauses: number;
}

const BARS = 28;
const LONG_PAUSE_MS = 1800;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useReadAloud() {
  const [state, setState] = useState<ReadAloudState>("idle");
  const [finalText, setFinalText] = useState("");
  const [interim, setInterim] = useState("");
  const [levels, setLevels] = useState<number[]>(() => new Array(BARS).fill(0));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recRef = useRef<Recognition | null>(null);
  const wantRef = useRef(false);
  const finalRef = useRef("");
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const firstHeardRef = useRef<number | null>(null);
  const lastHeardRef = useRef<number | null>(null);
  const pausesRef = useRef(0);
  // The newest interim text, readable from stop() without a stale closure
  const interimLatest = useRef("");

  useEffect(() => {
    if (!getCtor()) setState("unsupported");
  }, []);

  const stopAudio = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevels(new Array(BARS).fill(0));
  }, []);

  const startAudio = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    streamRef.current = stream;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    ctxRef.current = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const history: number[] = new Array(BARS).fill(0);
    let last = 0;
    const tick = (t: number) => {
      rafRef.current = requestAnimationFrame(tick);
      if (t - last < 60) return; // ~16 updates a second is plenty for bars
      last = t;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      history.shift();
      history.push(Math.min(1, rms * 5));
      setLevels([...history]);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const start = useCallback(async () => {
    const Ctor = getCtor();
    if (!Ctor) {
      setState("unsupported");
      return;
    }
    setErrorMsg(null);
    setState("starting");
    finalRef.current = "";
    setFinalText("");
    setInterim("");
    firstHeardRef.current = null;
    lastHeardRef.current = null;
    pausesRef.current = 0;

    try {
      await startAudio();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error");
      setErrorMsg(
        name === "NotAllowedError"
          ? "Microphone access is blocked. Allow it in the address bar, then try again."
          : "Couldn't open the microphone."
      );
      return;
    }

    wantRef.current = true;
    const launch = () => {
      const rec = new Ctor();
      rec.lang = "ja-JP";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        const now = performance.now();
        if (firstHeardRef.current === null) firstHeardRef.current = now;
        else if (lastHeardRef.current !== null && now - lastHeardRef.current > LONG_PAUSE_MS) pausesRef.current += 1;
        lastHeardRef.current = now;
        let interimText = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalRef.current += r[0].transcript;
          else interimText += r[0].transcript;
        }
        setFinalText(finalRef.current);
        interimLatest.current = interimText;
        setInterim(interimText);
      };
      rec.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return;
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          wantRef.current = false;
          setState("denied");
          setErrorMsg("Speech recognition is blocked. Allow the microphone, then try again.");
          return;
        }
        if (e.error === "network") {
          wantRef.current = false;
          setState("error");
          setErrorMsg("Speech recognition needs an internet connection in this browser.");
        }
      };
      // Chrome ends a session after a stretch of silence: keep going until the learner presses stop
      rec.onend = () => {
        if (wantRef.current) {
          try {
            launch();
          } catch {
            /* ignore */
          }
        }
      };
      recRef.current = rec;
      rec.start();
    };
    try {
      launch();
      setState("listening");
    } catch {
      wantRef.current = false;
      stopAudio();
      setState("error");
      setErrorMsg("Couldn't start speech recognition.");
    }
  }, [startAudio, stopAudio]);

  /** Stops recording and returns what was heard. */
  const stop = useCallback(async (): Promise<ReadAloudTake> => {
    wantRef.current = false;
    const rec = recRef.current;
    recRef.current = null;
    // Give the recogniser a moment to flush its last phrase as final
    if (rec) {
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        rec.onend = done;
        try {
          rec.stop();
        } catch {
          done();
        }
        setTimeout(done, 1200);
      });
    }
    stopAudio();
    setState((s) => (s === "listening" || s === "starting" ? "idle" : s));
    const transcript = (finalRef.current + " " + interimLatest.current).trim();
    const durationMs =
      firstHeardRef.current !== null && lastHeardRef.current !== null
        ? lastHeardRef.current - firstHeardRef.current + 600
        : null;
    interimLatest.current = "";
    setInterim("");
    return { transcript, durationMs, longPauses: pausesRef.current };
  }, [stopAudio]);

  const cancel = useCallback(() => {
    wantRef.current = false;
    try {
      recRef.current?.abort();
    } catch {
      /* ignore */
    }
    recRef.current = null;
    stopAudio();
    setInterim("");
    setState((s) => (s === "unsupported" ? s : "idle"));
  }, [stopAudio]);

  useEffect(() => () => cancel(), [cancel]);

  return { state, finalText, interim, levels, errorMsg, start, stop, cancel };
}
