import { NextResponse } from "next/server";
import type { HealthStatus } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGemini = Boolean(
    geminiKey && geminiKey !== "your_gemini_api_key_here"
  );

  const elevenLabsKey = process.env.ELEVENLABS_API_KEY?.trim();
  const hasElevenLabs = Boolean(elevenLabsKey);

  let hasVoicevox = false;
  const voicevoxUrl = process.env.VOICEVOX_URL?.trim() || "http://127.0.0.1:5002";
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 800);
    const res = await fetch(`${voicevoxUrl}/version`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    hasVoicevox = res.ok;
  } catch {
    hasVoicevox = false;
  }

  const status: HealthStatus = {
    gemini: hasGemini,
    voicevox: hasVoicevox,
    elevenlabs: hasElevenLabs,
    model: process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash",
    ttsModel:
      process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.8-flash-tts",
  };

  return NextResponse.json(status);
}
