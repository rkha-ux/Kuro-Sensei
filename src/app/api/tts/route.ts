import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { VOICE_PRESETS } from "@/lib/presets";
import type { VoiceEngine, VoicePresetId } from "@/lib/types";

export const runtime = "nodejs";

// Cache VOICEVOX availability and working Gemini TTS model to eliminate slow dead-port timeouts
let voicevoxCache: { available: boolean; checkedAt: number } | null = null;
let cachedGeminiTtsModel: string | null = null;
let geminiTtsUnavailableUntil = 0;

interface TtsRequestBody {
  text: string;
  lang?: "ja" | "en";
  engine: VoiceEngine;
  preset: VoicePresetId;
  speed: number;
}

/**
 * Wraps raw 16-bit PCM (24kHz mono, from Gemini TTS) into a standard WAV buffer
 * so HTMLAudioElement and Web Audio API decodeAudioData can play it cleanly.
 */
function pcmToWav(
  pcmData: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmData.length;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // Subchunk1Size (PCM)
  header.writeUInt16LE(1, 20); // AudioFormat (1 = PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmData]);
}

async function synthesizeVoicevox(
  text: string,
  presetId: VoicePresetId,
  speed: number
): Promise<Response | null> {
  const baseUrl = process.env.VOICEVOX_URL?.trim() || "http://127.0.0.1:5002";

  // Skip immediately if we recently confirmed VOICEVOX is not running locally
  if (
    voicevoxCache &&
    !voicevoxCache.available &&
    Date.now() - voicevoxCache.checkedAt < 30_000
  ) {
    return null;
  }

  const preset = VOICE_PRESETS[presetId] ?? VOICE_PRESETS.senpai;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 350);
  let queryRes: Response;
  try {
    queryRes = await fetch(
      `${baseUrl}/audio_query?text=${encodeURIComponent(text)}&speaker=${preset.voicevoxSpeakerId}`,
      { method: "POST", signal: controller.signal }
    );
  } catch {
    voicevoxCache = { available: false, checkedAt: Date.now() };
    return null;
  } finally {
    clearTimeout(timeout);
  }

  if (!queryRes.ok) {
    voicevoxCache = { available: false, checkedAt: Date.now() };
    return null;
  }
  voicevoxCache = { available: true, checkedAt: Date.now() };

  const audioQuery = (await queryRes.json()) as Record<string, unknown>;
  audioQuery.speedScale = Math.min(1.5, Math.max(0.5, speed));
  audioQuery.pitchScale = preset.voicevoxPitchScale;
  audioQuery.intonationScale = preset.voicevoxIntonationScale;

  const synthRes = await fetch(
    `${baseUrl}/synthesis?speaker=${preset.voicevoxSpeakerId}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(audioQuery),
    }
  );
  if (!synthRes.ok) return null;

  const wavBuffer = await synthRes.arrayBuffer();
  return new Response(wavBuffer, {
    headers: {
      "Content-Type": "audio/wav",
      "X-TTS-Engine": "voicevox",
    },
  });
}

async function synthesizeElevenLabs(
  text: string,
  presetId: VoicePresetId
): Promise<Response | null> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) return null;

  const preset = VOICE_PRESETS[presetId] ?? VOICE_PRESETS.senpai;
  const envMap: Record<VoicePresetId, string | undefined> = {
    genki: process.env.ELEVENLABS_VOICE_GENKI?.trim(),
    senpai: process.env.ELEVENLABS_VOICE_SENPAI?.trim(),
    mascot: process.env.ELEVENLABS_VOICE_MASCOT?.trim(),
  };
  const voiceId = envMap[presetId] || preset.elevenlabsDefaultVoiceId;

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: presetId === "senpai" ? 0.6 : 0.42,
          similarity_boost: 0.78,
          style: presetId === "genki" ? 0.55 : 0.3,
        },
      }),
    }
  );
  if (!res.ok) return null;

  const mp3Buffer = await res.arrayBuffer();
  return new Response(mp3Buffer, {
    headers: {
      "Content-Type": "audio/mpeg",
      "X-TTS-Engine": "elevenlabs",
    },
  });
}

async function synthesizeGeminiTts(
  text: string,
  presetId: VoicePresetId,
  lang: "ja" | "en"
): Promise<Response | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") return null;
  if (Date.now() < geminiTtsUnavailableUntil) return null;

  const preset = VOICE_PRESETS[presetId] ?? VOICE_PRESETS.senpai;
  const ai = new GoogleGenAI({ apiKey });
  const primaryTtsModel =
    process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.8-flash-tts";
  const ttsModels = cachedGeminiTtsModel
    ? [cachedGeminiTtsModel]
    : Array.from(
        new Set([
          primaryTtsModel,
          "gemini-3.8-flash-tts",
          "gemini-3.1-flash-tts-preview",
        ])
      );

  const styleDirective =
    presetId === "genki"
      ? "Energetic anime warmth"
      : presetId === "mascot"
        ? "Playful anime mascot"
        : "Calm anime senpai";

  const prompt = `${styleDirective}: ${text}`;

  let response;
  for (const ttsModel of ttsModels) {
    try {
      response = await ai.models.generateContent({
        model: ttsModel,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: preset.geminiVoiceName,
              },
            },
          },
        },
      });
      cachedGeminiTtsModel = ttsModel;
      break;
    } catch {
      cachedGeminiTtsModel = null;
      continue;
    }
  }
  if (!response) {
    // Back off briefly if Gemini TTS is unavailable so browser TTS responds instantly
    geminiTtsUnavailableUntil = Date.now() + 20_000;
    return null;
  }

  const part = response.candidates?.[0]?.content?.parts?.find(
    (p) => p.inlineData?.data
  );
  const inlineData = part?.inlineData;
  if (!inlineData?.data) return null;

  const rawBuf = Buffer.from(inlineData.data, "base64");
  const mime = inlineData.mimeType || "audio/L16;rate=24000";

  if (mime.includes("L16") || mime.includes("pcm")) {
    const rateMatch = mime.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const wav = pcmToWav(rawBuf, sampleRate);
    return new Response(new Uint8Array(wav), {
      headers: {
        "Content-Type": "audio/wav",
        "X-TTS-Engine": "gemini",
      },
    });
  }

  return new Response(new Uint8Array(rawBuf), {
    headers: {
      "Content-Type": mime,
      "X-TTS-Engine": "gemini",
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as TtsRequestBody;
    const text = (body.text || "").trim();
    if (!text) {
      return NextResponse.json({ error: "Text is required." }, { status: 400 });
    }

    const lang = body.lang || "ja";
    const engine = body.engine || "auto";
    const preset = body.preset || "senpai";
    const speed = Number(body.speed) || 1.0;

    if (engine === "browser") {
      return NextResponse.json(
        { fallback: "browser", reason: "Browser TTS selected." },
        { status: 422 }
      );
    }

    // Engine resolution order for "auto":
    // Japanese: VOICEVOX (if running locally) -> ElevenLabs -> Gemini TTS -> Browser fallback
    // English: ElevenLabs -> Gemini TTS -> Browser fallback
    const candidates: Array<Exclude<VoiceEngine, "auto" | "browser">> =
      engine === "auto"
        ? lang === "ja"
          ? ["voicevox", "elevenlabs", "gemini"]
          : ["elevenlabs", "gemini"]
        : [engine];

    for (const candidate of candidates) {
      try {
        let res: Response | null = null;
        if (candidate === "voicevox" && lang === "ja") {
          res = await synthesizeVoicevox(text, preset, speed);
        } else if (candidate === "elevenlabs") {
          res = await synthesizeElevenLabs(text, preset);
        } else if (candidate === "gemini") {
          res = await synthesizeGeminiTts(text, preset, lang);
        }
        if (res) return res;
      } catch (err) {
        console.warn(`[/api/tts] Engine "${candidate}" unavailable:`, err);
      }
    }

    return NextResponse.json(
      {
        fallback: "browser",
        reason: "No server TTS engine configured or reachable; using browser voice.",
      },
      { status: 422 }
    );
  } catch (err) {
    console.error("[/api/tts] Error:", err);
    return NextResponse.json(
      { fallback: "browser", error: "TTS synthesis failed." },
      { status: 500 }
    );
  }
}
