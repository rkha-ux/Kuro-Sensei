"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { VOICE_PRESETS } from "@/lib/presets";
import type { VoiceEngine, VoicePresetId } from "@/lib/types";

interface UseVoiceOutputOptions {
  engine: VoiceEngine;
  preset: VoicePresetId;
  speed: number;
}

export function useVoiceOutput({
  engine,
  preset,
  speed,
}: UseVoiceOutputOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeEngine, setActiveEngine] = useState<string>("ready");

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  // Sources scheduled while a streamed reply is still arriving
  const streamSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const syntheticSpeakingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const playbackTokenRef = useRef(0);

  const ensureAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      freqDataRef.current = new Uint8Array(
        new ArrayBuffer(analyser.frequencyBinCount)
      );
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const stop = useCallback(() => {
    playbackTokenRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      sourceRef.current = null;
    }
    streamSourcesRef.current.forEach((s) => {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // already stopped
      }
    });
    streamSourcesRef.current.clear();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    syntheticSpeakingRef.current = false;
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stop();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stop]);

  const speakWithBrowser = useCallback(
    (
      text: string,
      lang: "ja" | "en",
      speedVal: number,
      token: number
    ): Promise<void> => {
      return new Promise((resolve) => {
        if (
          typeof window === "undefined" ||
          !("speechSynthesis" in window) ||
          playbackTokenRef.current !== token
        ) {
          resolve();
          return;
        }

        const synth = window.speechSynthesis;
        const utterance = new SpeechSynthesisUtterance(text);
        const presetCfg = VOICE_PRESETS[preset] ?? VOICE_PRESETS.senpai;
        const targetLang = lang === "ja" ? "ja-JP" : "en-US";
        utterance.lang = targetLang;
        utterance.rate = Math.min(
          1.45,
          Math.max(0.65, speedVal + presetCfg.browserRateOffset)
        );
        utterance.pitch = lang === "ja" ? presetCfg.browserPitch : 1.0;

        const voices = synth.getVoices();
        const matching = voices.filter((v) =>
          v.lang.toLowerCase().startsWith(lang)
        );
        if (matching.length > 0) {
          // Prefer natural/neural/Google voices when available
          const preferred =
            matching.find((v) =>
              /google|natural|nanami|keita|kyoko|haruka|ayumi|aria|guy/i.test(
                v.name
              )
            ) || matching[0];
          utterance.voice = preferred;
        }

        setActiveEngine("browser");
        syntheticSpeakingRef.current = true;

        utterance.onend = () => {
          syntheticSpeakingRef.current = false;
          resolve();
        };
        utterance.onerror = () => {
          syntheticSpeakingRef.current = false;
          resolve();
        };

        synth.speak(utterance);
      });
    },
    [preset]
  );

  const fetchTtsAudio = useCallback(
    async (
      text: string,
      lang: "ja" | "en",
      speedVal: number,
      signal: AbortSignal
    ): Promise<{ response: Response; usedEngine: string } | null> => {
      if (engine === "browser") return null;
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            lang,
            engine,
            preset,
            speed: speedVal,
          }),
          signal,
        });
        if (!res.ok) return null;
        const usedEngine = res.headers.get("X-TTS-Engine") || engine;
        return { response: res, usedEngine };
      } catch {
        return null;
      }
    },
    [engine, preset]
  );

  /**
   * Plays raw 16-bit little-endian PCM while it downloads, so the voice starts as soon as
   * the first ~0.2s of audio arrives instead of after the whole clip.
   */
  const playPcmStream = useCallback(
    async (
      body: ReadableStream<Uint8Array>,
      ctx: AudioContext,
      analyser: AnalyserNode,
      sampleRate: number,
      playbackRate: number,
      token: number
    ): Promise<void> => {
      const reader = body.getReader();
      const minBatch = Math.floor(sampleRate * 0.2);
      let pending: number[] = [];
      let carry: number | null = null; // odd byte left over from the previous chunk
      let nextTime = 0;
      let last: AudioBufferSourceNode | null = null;

      const flush = () => {
        if (!pending.length) return;
        const buf = ctx.createBuffer(1, pending.length, sampleRate);
        buf.getChannelData(0).set(pending);
        pending = [];
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = playbackRate;
        src.connect(analyser);
        if (nextTime < ctx.currentTime + 0.02) nextTime = ctx.currentTime + 0.02;
        src.start(nextTime);
        nextTime += buf.duration / playbackRate;
        streamSourcesRef.current.add(src);
        src.onended = () => streamSourcesRef.current.delete(src);
        last = src;
      };

      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (playbackTokenRef.current !== token) {
            reader.cancel().catch(() => {});
            return;
          }
          if (done) break;
          let bytes = value;
          if (carry !== null) {
            const merged = new Uint8Array(bytes.length + 1);
            merged[0] = carry;
            merged.set(bytes, 1);
            bytes = merged;
            carry = null;
          }
          const even = bytes.length - (bytes.length % 2);
          if (even < bytes.length) carry = bytes[bytes.length - 1];
          const view = new DataView(bytes.buffer, bytes.byteOffset, even);
          for (let i = 0; i < even; i += 2) {
            pending.push(view.getInt16(i, true) / 32768);
          }
          if (pending.length >= minBatch) flush();
        }
        flush();
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        throw err;
      }

      const tail = last as AudioBufferSourceNode | null;
      if (!tail || playbackTokenRef.current !== token) return;
      await new Promise<void>((resolve) => {
        tail.addEventListener("ended", () => resolve(), { once: true });
      });
    },
    []
  );

  const playPreparedSegment = useCallback(
    async (
      text: string,
      lang: "ja" | "en",
      speedVal: number,
      token: number,
      prefetched?: Promise<{ response: Response; usedEngine: string } | null>
    ): Promise<void> => {
      const cleaned = text.trim();
      if (!cleaned || playbackTokenRef.current !== token) return;

      if (engine === "browser") {
        await speakWithBrowser(cleaned, lang, speedVal, token);
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = prefetched
          ? await prefetched
          : await fetchTtsAudio(cleaned, lang, speedVal, controller.signal);

        if (playbackTokenRef.current !== token) return;

        if (!result) {
          await speakWithBrowser(cleaned, lang, speedVal, token);
          return;
        }

        setActiveEngine(result.usedEngine);

        const ctx = ensureAudioContext();
        const analyser = analyserRef.current;
        if (!ctx || !analyser) {
          await speakWithBrowser(cleaned, lang, speedVal, token);
          return;
        }

        const pcmFormat = result.response.headers.get("X-TTS-Format");
        if (pcmFormat?.startsWith("pcm16") && result.response.body) {
          const rate = Number(pcmFormat.match(/rate=(\d+)/)?.[1]) || 24000;
          await playPcmStream(
            result.response.body,
            ctx,
            analyser,
            rate,
            Math.min(1.35, Math.max(0.7, speedVal)),
            token
          );
          return;
        }

        const audioBuffer = await ctx.decodeAudioData(
          await result.response.arrayBuffer()
        );
        if (playbackTokenRef.current !== token) return;

        await new Promise<void>((resolve) => {
          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;
          if (result.usedEngine !== "voicevox") {
            source.playbackRate.value = Math.min(1.35, Math.max(0.7, speedVal));
          }
          source.connect(analyser);
          sourceRef.current = source;

          source.onended = () => {
            if (sourceRef.current === source) {
              sourceRef.current = null;
            }
            resolve();
          };
          source.start(0);
        });
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (playbackTokenRef.current === token) {
          await speakWithBrowser(cleaned, lang, speedVal, token);
        }
      }
    },
    [engine, ensureAudioContext, fetchTtsAudio, playPcmStream, speakWithBrowser]
  );

  const speakTurn = useCallback(
    async (
      spokenFeedbackEn: string | undefined,
      japaneseText: string,
      overrideSpeed?: number
    ) => {
      stop();
      const token = playbackTokenRef.current;
      const effectiveSpeed = overrideSpeed ?? speed;
      setIsSpeaking(true);

      try {
        const enText = spokenFeedbackEn?.trim() || "";
        const jaText = japaneseText.trim();

        // Prefetch Japanese audio in parallel while English feedback is playing (zero gap!)
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const jaPrefetch =
          enText && jaText && engine !== "browser"
            ? fetchTtsAudio(jaText, "ja", effectiveSpeed, controller.signal)
            : undefined;

        if (enText) {
          await playPreparedSegment(enText, "en", effectiveSpeed, token);
        }
        if (playbackTokenRef.current === token && jaText) {
          await playPreparedSegment(
            jaText,
            "ja",
            effectiveSpeed,
            token,
            jaPrefetch
          );
        }
      } finally {
        if (playbackTokenRef.current === token) {
          setIsSpeaking(false);
        }
      }
    },
    [engine, fetchTtsAudio, playPreparedSegment, speed, stop]
  );

  const speakSingle = useCallback(
    async (text: string, lang: "ja" | "en" = "ja", overrideSpeed?: number) => {
      stop();
      const token = playbackTokenRef.current;
      const effectiveSpeed = overrideSpeed ?? speed;
      setIsSpeaking(true);
      try {
        await playPreparedSegment(text, lang, effectiveSpeed, token);
      } finally {
        if (playbackTokenRef.current === token) {
          setIsSpeaking(false);
        }
      }
    },
    [playPreparedSegment, speed, stop]
  );

  /**
   * Returns normalized 0..1 audio amplitude for the Jarvis visualizer.
   */
  const getOutputLevel = useCallback((): number => {
    if (
      (sourceRef.current || streamSourcesRef.current.size > 0) &&
      analyserRef.current &&
      freqDataRef.current
    ) {
      analyserRef.current.getByteFrequencyData(freqDataRef.current);
      let sum = 0;
      const data = freqDataRef.current;
      for (let i = 0; i < data.length; i++) {
        sum += data[i];
      }
      return Math.min(1, (sum / data.length / 255) * 2.1);
    }
    if (syntheticSpeakingRef.current) {
      const t = performance.now() * 0.008;
      return 0.25 + 0.22 * Math.sin(t) + 0.14 * Math.sin(t * 2.7);
    }
    return 0;
  }, []);

  return {
    isSpeaking,
    activeEngine,
    speakTurn,
    speakSingle,
    stop,
    getOutputLevel,
  };
}
