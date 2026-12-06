import { GoogleGenAI, type Schema } from "@google/genai";

/* Structured JSON from Gemini with a model fallback: a per-attempt time cap on the first model, then lighter ones,
   all inside one overall budget. Shared by the reading and listening routes. */

let cachedModel: { name: string; expiresAt: number } | null = null;
const noThinkingZero = new Set<string>();

export function apiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key !== "your_gemini_api_key_here" ? key : null;
}

export async function generateJson<T>(opts: {
  /** Log prefix, e.g. "/api/reading" */
  tag: string;
  systemInstruction: string;
  prompt: string;
  schema: Schema;
  temperature: number;
  maxOutputTokens: number;
  /** Time cap for the first model; lighter fallbacks get a little more */
  timeoutMs: number;
  /** Give up on every model after this long in total */
  budgetMs: number;
  /** Let the model think first (tokens); by default thinking is off for speed */
  thinkingBudget?: number;
}): Promise<T> {
  const deadline = Date.now() + opts.budgetMs;
  const ai = new GoogleGenAI({ apiKey: apiKey()! });
  const primary = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const first = cachedModel && cachedModel.expiresAt > Date.now() ? cachedModel.name : primary;
  const models = Array.from(
    new Set([first, primary, "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"])
  );

  let lastError: unknown = new Error("No model answered.");
  for (const [index, model] of models.entries()) {
    const left = deadline - Date.now();
    if (left < 2000) break;
    const cap = Math.min(left, index === 0 ? opts.timeoutMs : Math.round(opts.timeoutMs * 1.4));
    let thinkingZero = !opts.thinkingBudget && !noThinkingZero.has(model);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
          config: {
            systemInstruction: opts.systemInstruction,
            responseMimeType: "application/json",
            responseSchema: opts.schema,
            temperature: opts.temperature,
            maxOutputTokens: opts.maxOutputTokens,
            abortSignal: AbortSignal.timeout(cap),
            ...(thinkingZero
              ? { thinkingConfig: { thinkingBudget: 0 } }
              : opts.thinkingBudget
                ? { thinkingConfig: { thinkingBudget: opts.thinkingBudget } }
                : {}),
          },
        });
        const text = res.text?.trim();
        if (!text) throw new Error("Empty reply");
        const parsed = JSON.parse(text) as T;
        cachedModel = { name: model, expiresAt: Date.now() + 5 * 60_000 };
        return parsed;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (thinkingZero && (msg.includes("thinking") || msg.includes("INVALID_ARGUMENT"))) {
          thinkingZero = false;
          noThinkingZero.add(model);
          continue;
        }
        console.warn(`[${opts.tag}] ${model} failed:`, msg.replace(/\s+/g, " ").slice(0, 160));
        if (cachedModel?.name === model) cachedModel = null;
        break; // timeout, overload, quota, bad JSON: try the next model
      }
    }
  }
  throw lastError;
}

