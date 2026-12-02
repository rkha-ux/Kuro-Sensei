import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import type { CorrectionData, JlptLevel, SpeechRegister } from "@/lib/types";

export const runtime = "nodejs";

let cachedExplainModel: { name: string; expiresAt: number } | null = null;

interface ExplainTurn {
  role: "user" | "assistant";
  text: string;
}

interface ExplainRequestBody {
  question: string;
  correction: CorrectionData;
  thread?: ExplainTurn[];
  register: SpeechRegister;
  jlptLevel: JlptLevel;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ExplainRequestBody;
    const question = (body.question || "").trim();
    if (!question || !body.correction) {
      return NextResponse.json(
        { error: "Question and correction context are required." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === "your_gemini_api_key_here") {
      return NextResponse.json({
        answer: `Demo Mode: Here's a quick breakdown of "${body.correction.naturalJapanese}" (${body.correction.romaji}) — in ${body.register} Japanese at ${body.jlptLevel}, this phrasing sounds natural because it matches native particle and verb usage. Add GEMINI_API_KEY to .env.local for live English follow-up answers!`,
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const primaryModel =
      process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
    const preferredFirst =
      cachedExplainModel && cachedExplainModel.expiresAt > Date.now()
        ? cachedExplainModel.name
        : primaryModel;
    const modelCandidates = Array.from(
      new Set([
        preferredFirst,
        primaryModel,
        "gemini-3.8-flash-lite",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
      ])
    );

    const c = body.correction;
    const systemInstruction = `You are Kuro (クロ), a friendly, sharp Japanese tutor answering a side follow-up question in a dedicated English Q&A box so you DO NOT disrupt the user's main Japanese conversation.

STRICT RULES:
- Respond FULLY in clear, natural, encouraging English.
- Whenever you cite Japanese words or example sentences, include romaji (and brief English meaning) so it's effortless to read.
- Tailor explanations and examples to JLPT ${body.jlptLevel} and note ${body.register === "casual" ? "Casual (タメ口)" : "Formal (です・ます)"} nuance when relevant.
- Be concise, practical, and direct (2–5 short sentences or clean bullet points).

CORRECTION CONTEXT THE USER IS ASKING ABOUT:
- Error type: ${c.errorType}
- What the user said: "${c.userSaid}"
- Natural Japanese: "${c.naturalJapanese}" (${c.romaji})
${c.pitchAccentTip ? `- Pitch accent tip: ${c.pitchAccentTip}` : ""}
- Initial explanation: "${c.explanationEn}"`;

    const contents: Array<{ role: "user" | "model"; parts: [{ text: string }] }> =
      (body.thread || []).slice(-8).map((t) => ({
        role: t.role === "assistant" ? "model" : "user",
        parts: [{ text: t.text }],
      }));

    contents.push({
      role: "user",
      parts: [{ text: question }],
    });

    let response;
    let lastError: unknown;
    for (const candidateModel of modelCandidates) {
      let useThinkingZero = true;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: candidateModel,
            contents,
            config: {
              systemInstruction,
              temperature: 0.55,
              maxOutputTokens: 600,
              ...(useThinkingZero
                ? { thinkingConfig: { thinkingBudget: 0 } }
                : {}),
            },
          });
          cachedExplainModel = {
            name: candidateModel,
            expiresAt: Date.now() + 5 * 60 * 1000,
          };
          break;
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          if (
            useThinkingZero &&
            (msg.includes("thinking") || msg.includes("INVALID_ARGUMENT"))
          ) {
            useThinkingZero = false;
            continue;
          }
          if (
            msg.includes("404") ||
            msg.includes("NOT_FOUND") ||
            msg.includes("503") ||
            msg.includes("UNAVAILABLE") ||
            msg.includes("429")
          ) {
            break;
          }
          throw err;
        }
      }
      if (response) break;
    }

    if (!response?.text) {
      throw lastError ?? new Error("Could not generate explanation.");
    }

    return NextResponse.json({ answer: response.text.trim() });
  } catch (err) {
    console.error("[/api/explain] Error:", err);
    return NextResponse.json(
      {
        error:
          "Could not get an explanation right now. Please try again in a second.",
      },
      { status: 500 }
    );
  }
}
