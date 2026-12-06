import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { buildDemoTutorResponse, buildTutorSystemPrompt } from "@/lib/prompt";
import type {
  JlptLevel,
  SpeechRegister,
  TutorApiResponse,
  VoicePresetId,
} from "@/lib/types";

export const runtime = "nodejs";

// Cache the last fast working model in memory so we don't repeat 503/404 fallbacks every turn
let cachedFastModel: { name: string; expiresAt: number } | null = null;

// Models that reject thinkingBudget: 0, so we skip that setting instead of paying a failed round trip each turn
const noThinkingZero = new Set<string>();

// How long one model gets before we give up on it and try the next. Overloaded models can hang with no
// reply at all, so without this cap a turn could wait for minutes.
const PRIMARY_TIMEOUT_MS = 7000;
const FALLBACK_TIMEOUT_MS = 8000;

interface ChatHistoryItem {
  role: "user" | "assistant";
  plainText: string;
}

interface ChatRequestBody {
  message: string;
  history?: ChatHistoryItem[];
  register: SpeechRegister;
  jlptLevel: JlptLevel;
  topicId: string;
  customTopic?: string;
  voicePreset: VoicePresetId;
  audioBase64?: string;
  audioMimeType?: string;
}

const furiganaSegmentSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    text: { type: Type.STRING },
    reading: { type: Type.STRING },
  },
  required: ["text"],
};

const tutorResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    transcribedUserSpeech: {
      type: Type.STRING,
      description:
        "If raw audio was provided, the exact transcription of what the user spoke.",
    },
    japaneseSegments: {
      type: Type.ARRAY,
      items: furiganaSegmentSchema,
    },
    plainJapanese: { type: Type.STRING },
    romaji: { type: Type.STRING },
    englishTranslation: { type: Type.STRING },
    hasCorrection: { type: Type.BOOLEAN },
    correction: {
      type: Type.OBJECT,
      properties: {
        userSaid: { type: Type.STRING },
        naturalJapanese: { type: Type.STRING },
        naturalSegments: {
          type: Type.ARRAY,
          items: furiganaSegmentSchema,
        },
        romaji: { type: Type.STRING },
        pitchAccentTip: { type: Type.STRING },
        explanationEn: { type: Type.STRING },
        errorType: {
          type: Type.STRING,
          enum: ["pronunciation", "grammar", "phrasing", "translation"],
        },
      },
      required: [
        "userSaid",
        "naturalJapanese",
        "naturalSegments",
        "romaji",
        "explanationEn",
        "errorType",
      ],
    },
    spokenFeedbackEn: { type: Type.STRING },
    mood: {
      type: Type.STRING,
      enum: ["neutral", "happy", "encouraging", "thinking", "playful"],
    },
    slangNotes: {
      type: Type.ARRAY,
      description:
        "One entry per slang, young people's or net word in the user's message or your reply; empty if none.",
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          reading: { type: Type.STRING },
          meaningEn: { type: Type.STRING },
          standard: { type: Type.STRING },
          tone: { type: Type.STRING, enum: ["casual", "net", "rude"] },
        },
        required: ["term", "meaningEn", "standard", "tone"],
      },
    },
    suggestedReplies: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          segments: {
            type: Type.ARRAY,
            items: furiganaSegmentSchema,
          },
          plain: { type: Type.STRING },
          romaji: { type: Type.STRING },
          english: { type: Type.STRING },
        },
        required: ["segments", "plain", "romaji", "english"],
      },
    },
  },
  required: [
    "japaneseSegments",
    "plainJapanese",
    "romaji",
    "englishTranslation",
    "hasCorrection",
    "mood",
    "suggestedReplies",
  ],
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const message = (body.message || "").trim();
    const hasAudio = Boolean(body.audioBase64 && body.audioMimeType);

    if (!message && !hasAudio) {
      return NextResponse.json(
        { error: "Message or audio input is required." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === "your_gemini_api_key_here") {
      const demo = buildDemoTutorResponse(
        message || "こんにちは",
        body.register || "casual",
        body.jlptLevel || "N4"
      );
      return NextResponse.json(demo);
    }

    const ai = new GoogleGenAI({ apiKey });
    const primaryModel =
      process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
    const preferredFirst =
      cachedFastModel && cachedFastModel.expiresAt > Date.now()
        ? cachedFastModel.name
        : primaryModel;
    const modelCandidates = Array.from(
      new Set([
        preferredFirst,
        primaryModel,
        // Fast, light models that answer in ~1-2s when the main model is busy
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.1-flash-lite",
      ])
    );

    const systemInstruction = buildTutorSystemPrompt({
      register: body.register || "casual",
      jlptLevel: body.jlptLevel || "N4",
      topicId: body.topicId || "free-talk",
      customTopic: body.customTopic,
      voicePreset: body.voicePreset || "senpai",
      hasAudioInput: hasAudio,
    });

    const recentHistory = (body.history || []).slice(-8);
    const contents: Array<{
      role: "user" | "model";
      parts: Array<
        | { text: string }
        | { inlineData: { data: string; mimeType: string } }
      >;
    }> = recentHistory.map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.plainText }],
    }));

    const userParts: Array<
      { text: string } | { inlineData: { data: string; mimeType: string } }
    > = [];

    if (hasAudio && body.audioBase64 && body.audioMimeType) {
      userParts.push({
        inlineData: {
          data: body.audioBase64,
          mimeType: body.audioMimeType,
        },
      });
      userParts.push({
        text: message
          ? `Listen to my audio clip (live STT preview: "${message}"). Analyze my actual pronunciation, pitch accent, and grammar, then respond.`
          : "Listen to my audio clip. Transcribe what I said, check my pronunciation/pitch accent and grammar, and respond naturally.",
      });
    } else {
      userParts.push({ text: message });
    }

    contents.push({
      role: "user",
      parts: userParts,
    });

    let response;
    let lastError: unknown;
    for (const [index, candidateModel] of modelCandidates.entries()) {
      let useThinkingZero = !noThinkingZero.has(candidateModel);
      const timeoutMs = index === 0 ? PRIMARY_TIMEOUT_MS : FALLBACK_TIMEOUT_MS;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: candidateModel,
            contents,
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              responseSchema: tutorResponseSchema,
              temperature: 0.65,
              maxOutputTokens: 2048,
              abortSignal: AbortSignal.timeout(timeoutMs),
              ...(useThinkingZero
                ? { thinkingConfig: { thinkingBudget: 0 } }
                : {}),
            },
          });
          // Remember this working model for 5 minutes to avoid slow fallback retries
          cachedFastModel = {
            name: candidateModel,
            expiresAt: Date.now() + 5 * 60 * 1000,
          };
          break;
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);

          // If a model doesn't support thinkingBudget: 0, retry immediately without it
          if (
            useThinkingZero &&
            (msg.includes("thinking") || msg.includes("INVALID_ARGUMENT"))
          ) {
            useThinkingZero = false;
            noThinkingZero.add(candidateModel);
            continue;
          }

          const isTimeout =
            (err instanceof Error && err.name === "AbortError") ||
            msg.includes("aborted") ||
            msg.includes("TimeoutError");
          const isNotFound =
            msg.includes("404") ||
            msg.includes("NOT_FOUND") ||
            msg.includes("no longer available");
          const isOverloaded =
            msg.includes("503") ||
            msg.includes("UNAVAILABLE") ||
            msg.includes("high demand") ||
            msg.includes("429") ||
            msg.includes("RESOURCE_EXHAUSTED");

          if (isTimeout) {
            // The model hung: stop preferring it and move straight to a faster one
            if (cachedFastModel?.name === candidateModel) cachedFastModel = null;
            break;
          }
          if (isNotFound) {
            break;
          }
          if (isOverloaded) {
            // Immediately move to the next faster fallback model (e.g. flash-lite) instead of sleeping
            break;
          }
          throw err;
        }
      }
      if (response) break;
    }

    if (!response) {
      const rawMsg =
        lastError instanceof Error ? lastError.message : String(lastError);
      if (
        rawMsg.includes("503") ||
        rawMsg.includes("UNAVAILABLE") ||
        rawMsg.includes("aborted") ||
        rawMsg.includes("429")
      ) {
        return NextResponse.json(
          {
            error:
              "Gemini is busy right now. Try again in a few seconds.",
          },
          { status: 503 }
        );
      }
      throw lastError ?? new Error("No available Gemini model succeeded.");
    }

    const rawText = response.text;
    if (!rawText) {
      throw new Error("Empty response from Gemini model.");
    }

    const parsed = JSON.parse(rawText) as TutorApiResponse;
    if (!parsed.japaneseSegments?.length && parsed.plainJapanese) {
      parsed.japaneseSegments = [{ text: parsed.plainJapanese }];
    }
    // Keep slang notes short and well-formed; the model sometimes repeats a word
    const seen = new Set<string>();
    parsed.slangNotes = (parsed.slangNotes ?? [])
      .filter((n) => n?.term?.trim() && n.meaningEn?.trim() && !seen.has(n.term) && seen.add(n.term))
      .slice(0, 3);
    if (!parsed.hasCorrection) {
      parsed.correction = undefined;
      parsed.spokenFeedbackEn = "";
    }

    return NextResponse.json(parsed);
  } catch (err) {
    console.error("[/api/chat] Error:", err);
    const errorMessage =
      err instanceof Error ? err.message : "Couldn't generate a reply.";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
