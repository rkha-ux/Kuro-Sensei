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
    Date.now() - voicevoxCache.checkedAt < 5 * 60_000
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
  presetId: VoicePresetId
): Promise<Response | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") return null;
  if (Date.now() < geminiTtsUnavailableUntil) return null;

  const preset = VOICE_PRESETS[presetId] ?? VOICE_PRESETS.senpai;
  const ai = new GoogleGenAI({ apiKey });
  const primaryTtsModel =
    process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.8-flash-lite-tts";
  // Lite TTS streams its first audio in ~0.5s; the others take ~1.5-3s before any sound.
  const ttsModels = Array.from(
    new Set([
      ...(cachedGeminiTtsModel ? [cachedGeminiTtsModel] : []),
      primaryTtsModel,
      "gemini-3.8-flash-lite-tts",
      "gemini-3.1-flash-tts-preview",
      "gemini-3.8-flash-tts",
    ])
  );

  // Shortest wait Google asked for among models that are out of quota (free tier: 10 voice requests per day per model)
  let quotaRetryMs: number | null = null;
  for (const ttsModel of ttsModels) {
    try {
      // Send only the line to speak. A style label in front ("Calm anime senpai: ...") was read out loud
      // before every reply; each preset already has its own Gemini voice, which carries the character.
      const stream = await ai.models.generateContentStream({
        model: ttsModel,
        contents: [{ role: "user", parts: [{ text }] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: preset.geminiVoiceName },
            },
          },
          abortSignal: AbortSignal.timeout(20_000),
        },
      });
      const iterator = stream[Symbol.asyncIterator]();

      // Wait for the first audio chunk here, so a failing model still falls through to the next one
      let first: { data: Buffer; mime: string } | null = null;
      while (!first) {
        const { value, done } = await iterator.next();
        if (done) break;
        const inline = value.candidates?.[0]?.content?.parts?.find(
          (p) => p.inlineData?.data
        )?.inlineData;
        if (inline?.data) {
          first = {
            data: Buffer.from(inline.data, "base64"),
            mime: inline.mimeType || "audio/L16;rate=24000",
          };
        }
      }
      if (!first) continue;
      cachedGeminiTtsModel = ttsModel;

      const rateMatch = first.mime.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      const mimeLower = first.mime.toLowerCase();
      const isPcm = mimeLower.includes("l16") || mimeLower.includes("pcm");

      if (!isPcm) {
        // Not raw PCM: collect it all and send it as one file
        const parts = [first.data];
        for (let r = await iterator.next(); !r.done; r = await iterator.next()) {
          const d = r.value.candidates?.[0]?.content?.parts?.find(
            (p) => p.inlineData?.data
          )?.inlineData?.data;
          if (d) parts.push(Buffer.from(d, "base64"));
        }
        return new Response(new Uint8Array(Buffer.concat(parts)), {
          headers: { "Content-Type": first.mime, "X-TTS-Engine": "gemini" },
        });
      }

      // Raw 16-bit PCM: pass chunks straight through so the browser can start playing right away
      const firstChunk = first.data;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(firstChunk));
        },
        async pull(controller) {
          try {
            const { value, done } = await iterator.next();
            if (done) {
              controller.close();
              return;
            }
            const d = value.candidates?.[0]?.content?.parts?.find(
              (p) => p.inlineData?.data
            )?.inlineData?.data;
            if (d) controller.enqueue(new Uint8Array(Buffer.from(d, "base64")));
          } catch (err) {
            controller.error(err);
          }
        },
        async cancel() {
          await iterator.return?.(undefined);
        },
      });
      return new Response(body, {
        headers: {
          "Content-Type": "application/octet-stream",
          "X-TTS-Engine": "gemini",
          "X-TTS-Format": `pcm16;rate=${sampleRate}`,
          "Cache-Control": "no-store",
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[/api/tts] ${ttsModel} failed:`, msg.replace(/\s+/g, " ").slice(0, 200));
      if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
        const retrySec = Number(msg.match(/retryDelay\W+(\d+)s/)?.[1]) || 20;
        quotaRetryMs = Math.min(quotaRetryMs ?? Infinity, retrySec * 1000);
      }
      if (cachedGeminiTtsModel === ttsModel) cachedGeminiTtsModel = null;
      continue;
    }
  }

  // Only stop trying Gemini voice for a while when it is out of quota. One odd failure (a line the model
  // refused, a network blip) should not switch every reply after it to the browser voice.
  if (quotaRetryMs !== null) {
    geminiTtsUnavailableUntil = Date.now() + Math.min(quotaRetryMs, 60 * 60_000);
  }
  return null;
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
          res = await synthesizeGeminiTts(text, preset);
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
