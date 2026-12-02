"use client";

import { useEffect, useRef } from "react";
import type { TutorMood } from "@/lib/types";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

interface JarvisOrbProps {
  state: OrbState;
  mood?: TutorMood;
  getInputLevel: () => number;
  getOutputLevel: () => number;
  onClick?: () => void;
  size?: number;
}

export function JarvisOrb({
  state,
  mood = "neutral",
  getInputLevel,
  getOutputLevel,
  onClick,
  size = 204,
}: JarvisOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const moodRef = useRef(mood);
  const inputFnRef = useRef(getInputLevel);
  const outputFnRef = useRef(getOutputLevel);

  stateRef.current = state;
  moodRef.current = mood;
  inputFnRef.current = getInputLevel;
  outputFnRef.current = getOutputLevel;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let animId = 0;
    let smoothedLevel = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const t = (now - startTime) * 0.001;
      const curState = stateRef.current;
      const curMood = moodRef.current;

      const rawLevel =
        curState === "listening"
          ? inputFnRef.current()
          : curState === "speaking"
            ? outputFnRef.current()
            : curState === "thinking"
              ? 0.18 + 0.08 * Math.sin(t * 4.5)
              : 0.04 + 0.02 * Math.sin(t * 1.4);

      smoothedLevel += (rawLevel - smoothedLevel) * 0.22;

      const cx = size / 2;
      const cy = size / 2;

      ctx.clearRect(0, 0, size, size);

      // State color palette (cyber-zen restrained hues)
      let primary = "#2DD4BF"; // jade teal
      let secondary = "#14B8A6";
      let glowRgba = "rgba(45, 212, 191,";

      if (curState === "listening") {
        primary = "#F97316"; // torii vermilion
        secondary = "#FB923C";
        glowRgba = "rgba(249, 115, 22,";
      } else if (curState === "thinking") {
        primary = "#EAB308"; // kinpaku gold
        secondary = "#FACC15";
        glowRgba = "rgba(234, 179, 8,";
      } else if (curState === "speaking" && curMood === "playful") {
        primary = "#38BDF8";
        secondary = "#2DD4BF";
        glowRgba = "rgba(56, 189, 248,";
      }

      // 1. Ambient core halo
      const haloRadius = size * 0.46 + smoothedLevel * 10;
      const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, haloRadius);
      grad.addColorStop(0, `${glowRgba} ${0.22 + smoothedLevel * 0.22})`);
      grad.addColorStop(0.55, `${glowRgba} ${0.06 + smoothedLevel * 0.07})`);
      grad.addColorStop(1, `${glowRgba} 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Outer precision HUD dial ticks (60 ticks)
      const outerR = size * 0.44;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (curState === "thinking" ? 0.45 : 0.06));
      for (let i = 0; i < 60; i++) {
        const angle = (i / 60) * Math.PI * 2;
        const major = i % 5 === 0;
        const inner = outerR - (major ? 6 : 3);
        ctx.strokeStyle = major
          ? `${glowRgba} 0.45)`
          : "rgba(148, 163, 184, 0.16)";
        ctx.lineWidth = major ? 1.4 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outerR, Math.sin(angle) * outerR);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Rotating segmented Jarvis HUD arcs
      const arcR = size * 0.365;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * (curState === "thinking" ? 1.6 : 0.25));
      ctx.strokeStyle = `${glowRgba} 0.5)`;
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        const startA = k * ((Math.PI * 2) / 3) + 0.2;
        ctx.beginPath();
        ctx.arc(0, 0, arcR, startA, startA + 1.15);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Reactive radial waveform ring
      const waveBaseR = size * 0.275;
      const points = 64;
      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const idx = i % points;
        const angle = (idx / points) * Math.PI * 2;
        const harmonic =
          Math.sin(angle * 4 + t * 5.2) * 0.45 +
          Math.cos(angle * 7 - t * 3.8) * 0.35 +
          Math.sin(angle * 11 + t * 7.1) * 0.2;
        const amp =
          curState === "idle"
            ? 1.8 * Math.sin(angle * 3 + t * 1.5)
            : (5 + smoothedLevel * 22) * (0.55 + 0.45 * harmonic);
        const r = waveBaseR + amp;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = `${glowRgba} ${0.08 + smoothedLevel * 0.14})`;
      ctx.fill();

      // 5. Inner core disc
      const coreR = size * 0.175 + smoothedLevel * 3.5;
      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.25,
        cy - coreR * 0.25,
        2,
        cx,
        cy,
        coreR
      );
      coreGrad.addColorStop(0, "#19222E");
      coreGrad.addColorStop(1, "#0B0F15");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 6. Kanji core mark "黒"
      ctx.fillStyle = "#ECEAE4";
      ctx.font = `600 ${Math.round(size * 0.115)}px "Noto Sans JP", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("黒", cx, cy + 1);

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [size]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Toggle voice interaction"
      className="group relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/60 transition-transform duration-200 active:scale-[0.98]"
      style={{ width: size, height: size }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block cursor-pointer"
      />
    </button>
  );
}
