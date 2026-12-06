import { NextRequest, NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { apiKey, generateJson } from "@/lib/geminiJson";
import { JLPT_GUIDELINES } from "@/lib/presets";
import type { JlptLevel } from "@/lib/types";
import { fullReading, hasKanji, toHiragana } from "@/lib/reading";
import {
  ARCHETYPES,
  alignKana,
  clipKana,
  compareKana,
  roughMistakes,
  clipRomaji,
  phraseRomaji,
  scoreFromDiff,
  type Archetype,
  type ClipSource,
  type ListeningClip,
  type ListeningMistake,
  type ListeningResult,
  type MistakeKind,
} from "@/lib/listening";
import { sampleClip } from "@/lib/listeningSamples";

export const runtime = "nodejs";

/* Listening practice (聞き取り): one route, two jobs.
   - clip:  invent an original character and write one line they say, with furigana and a translation
   - grade: score what the learner wrote against the line's sound, and explain the mistakes */

const LEVELS: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];
const ARCHETYPE_IDS = Object.keys(ARCHETYPES) as Archetype[];

/* ---------- clip ---------- */

const clipSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    line: { type: Type.STRING },
    characterName: { type: Type.STRING },
    characterNameReading: { type: Type.STRING },
    archetype: { type: Type.STRING, enum: ARCHETYPE_IDS },
    vibeEn: { type: Type.STRING },
    sceneEn: { type: Type.STRING },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { text: { type: Type.STRING }, reading: { type: Type.STRING } },
        required: ["text"],
      },
    },
    kana: { type: Type.STRING },
    english: { type: Type.STRING },
  },
  required: ["line", "characterName", "archetype", "vibeEn", "sceneEn", "segments", "kana", "english"],
};

const LINE_LENGTH: Record<JlptLevel, string> = {
  N5: "one short sentence, about 8-15 kana long",
  N4: "one sentence, about 15-25 kana long",
  N3: "one or two sentences, about 20-35 kana long",
  N2: "one or two sentences, about 30-45 kana long",
  N1: "one or two sentences, about 35-55 kana long",
};

const SOURCE_BRIEF: Record<Exclude<ClipSource, "random">, string> = {
  anime:
    "an anime-style scene: a battle, a rivalry, a club, a school rooftop, a festival, a confession, a comic moment. Use the casual, expressive speech anime characters use (ぞ, ぜ, だろ, じゃん, かよ, の, わ…) where it suits the character",
  drama:
    "a Japanese TV drama or everyday-life scene: a café, an office, a family dinner, a station, a phone call, a shop. Natural spoken Japanese, polite or casual as the scene needs",
};

const ARCHETYPE_BRIEF: Record<Archetype, string> = {
  "shonen-hero": "a loud, warm-hearted hero who never gives up (casual, energetic: ぜ, ぞ, だろ)",
  "cool-senpai": "a calm, cool upperclassman or mentor who speaks briefly (casual, measured)",
  tsundere: "a proud character who hides that they care, sharp then flustered (casual, べ、別に…)",
  "gentle-heroine": "a kind, soft-spoken character (gentle casual or polite: ね, よ, の)",
  rival: "a confident rival who teases and challenges (casual, cocky)",
  "comic-sidekick": "a funny, over-the-top sidekick (casual, exaggerated reactions)",
  villain: "a calm, polite, unsettling antagonist (polite or formal speech)",
  everyday: "an ordinary person in daily life (natural casual or polite speech)",
};
const SOURCE_ARCHETYPES: Record<Exclude<ClipSource, "random">, Archetype[]> = {
  anime: ["shonen-hero", "cool-senpai", "tsundere", "gentle-heroine", "rival", "comic-sidekick", "villain"],
  drama: ["everyday", "everyday", "cool-senpai", "gentle-heroine", "comic-sidekick"],
};
const NAMES = [
  ["はると", "Haruto"], ["ゆい", "Yui"], ["そうた", "Sōta"], ["ひな", "Hina"], ["れん", "Ren"], ["みお", "Mio"],
  ["だいち", "Daichi"], ["さくら", "Sakura"], ["こうき", "Kōki"], ["あおい", "Aoi"], ["しん", "Shin"], ["ことね", "Kotone"],
  ["りく", "Riku"], ["まひろ", "Mahiro"], ["けんじ", "Kenji"], ["なつみ", "Natsumi"], ["ゆうま", "Yūma"], ["ちはる", "Chiharu"],
  ["たいが", "Taiga"], ["のぞみ", "Nozomi"], ["いつき", "Itsuki"], ["かえで", "Kaede"], ["ごろう", "Gorō"], ["るり", "Ruri"],
] as const;
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

function clipPrompt(
  level: JlptLevel,
  source: Exclude<ClipSource, "random">,
  archetype: Archetype,
  name: string,
  avoid: string[]
) {
  const system = `You write listening-practice lines (聞き取り) for ChottoBot, a Japanese tutor app.

ORIGINAL ONLY: invent a brand-new character and a brand-new line. Never quote, paraphrase or name any real anime, manga,
drama, game, film, character, actor or famous catchphrase. Use the character name you are given.

LEVEL: ${JLPT_GUIDELINES[level].promptRule}
LINE: ${LINE_LENGTH[level]}, something this character would really say aloud in the scene, with emotion. It must sound
natural when read by a text-to-speech voice, so avoid stutters made of single letters, long ellipses and emoji.

GRAMMAR: the line is used to teach grammar, so it must be 100% correct, natural Japanese. Write it in "line" first,
then check every verb form (te-form before みろ/しまう/いる, potential, volitional, negative) and every particle, and
fix it there before writing the segments. Prefer a simple correct line over a clever doubtful one.

SEGMENTS: split the line into words in reading order, punctuation as its own segment. Keep every word WHOLE with its
okurigana and verb endings in ONE segment: 大きな, 決めた, 諦める, 行こう, 食べたい, 閉まっちゃう (never 大|きな or 決め|た).
Particles are their own segments (は, を, に, が, よ, ぞ…).
Give "reading" in hiragana ONLY for segments that contain kanji; it covers the WHOLE segment as read in this context
(大きな→おおきな, 今日→きょう, 一緒に→いっしょに, 行こう→いこう). Joining all segment texts must give the exact line.
kana: the whole line as it is read aloud, in hiragana only (katakana words in hiragana too), particles は, へ and を
written as spelled, no punctuation or spaces: 新しいケーキを食べよう！→あたらしいけーきをたべよう.

CHARACTER: ${name}, ${ARCHETYPE_BRIEF[archetype]}. Write the line in that character's voice.
characterName: "${name}" in romaji as given; characterNameReading: its hiragana. archetype: "${archetype}". vibeEn: 3-7 English words on their personality.
sceneEn: one English sentence setting the scene, without revealing the words of the line. english: a natural translation.`;
  const prompt = `Write one ${level} line for ${SOURCE_BRIEF[source]}.${
    avoid.length
      ? `
The learner just heard these lines; write something different in words and situation:
${avoid.map((a) => `- ${a}`).join("\n")}`
      : ""
  }`;
  return { system, prompt };
}

interface RawClip {
  line?: string;
  characterName: string;
  characterNameReading?: string;
  archetype: string;
  vibeEn: string;
  sceneEn: string;
  segments: Array<{ text: string; reading?: string }>;
  kana?: string;
  english: string;
}

/* The model sometimes splits a word from its okurigana (食|べ, 新|しい) and then reads the kanji alone, wrongly
   (新→しん). The line's full reading, asked for separately, is far more reliable, so: glue okurigana back on, then
   re-fit every kanji run's reading to the full reading. The score is measured against that, and the voice reads the
   same text, so what the learner hears and what they're marked against always agree. */

const KANJI = /[㐀-鿿々〆ヶ]/;
const STANDALONE = new Set([
  "は", "が", "を", "に", "で", "と", "の", "も", "へ", "や", "か", "よ", "ね", "ぞ", "ぜ", "さ", "な", "わ", "だ",
  "です", "から", "まで", "より", "けど", "って", "し", "ので", "のに", "だよ", "だぞ", "だね", "かな", "よね",
]);

function glueOkurigana(segments: Array<{ text: string; reading?: string }>) {
  const out: Array<{ text: string; reading?: string }> = [];
  for (const seg of segments) {
    const prev = out[out.length - 1];
    if (prev && KANJI.test(prev.text.slice(-1)) && /^[ぁ-ゖ]+$/.test(seg.text) && !STANDALONE.has(seg.text)) {
      prev.reading = (prev.reading ?? prev.text) + seg.text;
      prev.text += seg.text;
    } else out.push({ ...seg });
  }
  return out;
}

/** Split each segment into literal kana and kanji runs, then match the whole line against its full reading.
    First try with the model's own reading for words that are kanji only (it is usually right for those, and it
    pins down where one word ends and the next begins); then with every kanji run open. Two open runs side by side
    are ambiguous (明日|一緒 against あしたいっしょ), so that case is refused rather than guessed. */
function fitReadings(segments: Array<{ text: string; reading?: string }>, fullKana: string) {
  const target = compareKana(fullKana);
  if (!target) return null;
  // Literal parts are hiragana (and ー) only after compareKana, so they need no regex escaping
  type Part = { seg: number; kanji: boolean; text: string; known?: string };
  const parts: Part[] = [];
  segments.forEach((seg, i) => {
    const runs = seg.text.match(/[㐀-鿿々〆ヶ]+|[^㐀-鿿々〆ヶ]+/g) ?? [];
    for (const run of runs) {
      const kanji = KANJI.test(run);
      const text = kanji ? run : compareKana(run);
      const known = kanji && runs.length === 1 && seg.reading ? compareKana(seg.reading) : undefined;
      if (text) parts.push({ seg: i, kanji, text, ...(known ? { known } : {}) });
    }
  });

  const attempt = (useKnown: boolean) => {
    const open = parts.map((p) => p.kanji && !(useKnown && p.known));
    if (open.some((o, i) => o && open[i + 1])) return null;
    const re = new RegExp(
      "^" + parts.map((p, i) => (open[i] ? "(.+?)" : p.kanji ? p.known! : p.text)).join("") + "$",
      "u"
    );
    const m = target.match(re);
    if (!m) return null;
    const readings = segments.map(() => "");
    let g = 1;
    parts.forEach((p, i) => {
      readings[p.seg] += open[i] ? m[g++] : p.kanji ? p.known! : p.text;
    });
    return segments.map((seg, i) =>
      KANJI.test(seg.text) ? { text: seg.text, reading: readings[i] } : { text: seg.text }
    );
  };
  return attempt(true) ?? attempt(false);
}

function cleanClip(raw: RawClip, level: JlptLevel, source: Exclude<ClipSource, "random">): ListeningClip {
  const glued = glueOkurigana(
    (raw.segments ?? []).map((s) => ({ ...s, text: (s.text ?? "").replace(/[\s　]+/g, "") })).filter((s) => s.text)
  );
  const fitted = raw.kana ? fitReadings(glued, raw.kana) : null;
  if (!fitted) console.warn("[/api/listening] readings not re-fitted for", glued.map((x) => x.text).join(""));
  const segments = (fitted ?? glued).map((s) =>
      s.reading && hasKanji(s.text) && s.reading !== s.text
        ? { text: s.text, reading: fullReading(s.text, toHiragana(s.reading)) }
        : { text: s.text }
    );
  const kana = clipKana(segments);
  if (compareKana(kana).length < 3) throw new Error("Clip came back empty.");
  const archetype = (ARCHETYPE_IDS as string[]).includes(raw.archetype) ? (raw.archetype as Archetype) : "everyday";
  return {
    id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    level,
    source,
    character: {
      name: raw.characterName?.trim() || "Someone",
      ...(raw.characterNameReading ? { nameReading: raw.characterNameReading } : {}),
      archetype,
      vibeEn: raw.vibeEn ?? "",
    },
    sceneEn: raw.sceneEn ?? "",
    segments,
    plain: segments.map((s) => s.text).join(""),
    kana,
    romaji: clipRomaji(segments),
    english: raw.english ?? "",
    voice: ARCHETYPES[archetype].voice,
  };
}

/* ---------- grade ---------- */

const MISTAKE_KINDS: MistakeKind[] = ["pronunciation", "verb", "grammar", "particle", "vocabulary"];

const gradeSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    mistakes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          youWrote: { type: Type.STRING },
          correct: { type: Type.STRING },
          reading: { type: Type.STRING },
          kind: { type: Type.STRING, enum: MISTAKE_KINDS },
          explanationEn: { type: Type.STRING },
          verbDictionary: { type: Type.STRING },
          verbForm: { type: Type.STRING },
          verbFormNameEn: { type: Type.STRING },
        },
        required: ["youWrote", "correct", "reading", "kind", "explanationEn"],
      },
    },
    tipEn: { type: Type.STRING },
  },
  required: ["mistakes"],
};

interface RawGrade {
  mistakes: Array<{
    youWrote: string;
    correct: string;
    reading: string;
    kind: string;
    explanationEn: string;
    verbDictionary?: string;
    verbForm?: string;
    verbFormNameEn?: string;
  }>;
  tipEn?: string;
}

/** Kanji the line itself uses are read with the line's own furigana (longest words first), so writing the line
    exactly always reads the same as the line. Only kanji left over after that go to the model. */
function readWithClip(answer: string, clip: ListeningClip): string {
  const words = clip.segments
    .filter((s) => s.reading && hasKanji(s.text))
    .sort((a, b) => b.text.length - a.text.length);
  let out = answer;
  for (const w of words) out = out.split(w.text).join(w.reading!);
  return out;
}

async function answerKana(raw: string, clip: ListeningClip): Promise<string> {
  const answer = readWithClip(raw, clip);
  if (!hasKanji(answer) || !apiKey()) return toHiragana(answer);
  try {
    const out = await generateJson<{ kana: string }>({
      tag: "/api/listening",
      systemInstruction:
        "Convert the Japanese text to its reading in hiragana only, as it would be read aloud in context, but write the particles は, へ and を as they are spelled. Keep the same order. No punctuation, no spaces, no explanations.",
      prompt: answer,
      schema: { type: Type.OBJECT, properties: { kana: { type: Type.STRING } }, required: ["kana"] },
      temperature: 0,
      maxOutputTokens: 600,
      timeoutMs: 5_000,
      budgetMs: 10_000,
    });
    return out.kana || toHiragana(answer);
  } catch {
    return toHiragana(answer);
  }
}

/* ---------- handler ---------- */

type Body =
  | { action: "clip"; level: JlptLevel; source: ClipSource; avoid?: string[]; avoidId?: string; lastArchetype?: Archetype }
  | { action: "grade"; clip: ListeningClip; answer: string };

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  if (body.action === "clip") {
    const level = LEVELS.includes(body.level) ? body.level : "N5";
    const source: Exclude<ClipSource, "random"> =
      body.source === "anime" || body.source === "drama" ? body.source : Math.random() < 0.6 ? "anime" : "drama";
    if (!apiKey()) return NextResponse.json({ clip: sampleClip(level, body.avoidId), notice: "demo" });
    try {
      const pool = SOURCE_ARCHETYPES[source].filter((a) => a !== body.lastArchetype);
      const archetype = pick(pool.length ? pool : SOURCE_ARCHETYPES[source]);
      const [nameReading, name] = pick(NAMES);
      const avoid = (Array.isArray(body.avoid) ? body.avoid : [])
        .filter((a): a is string => typeof a === "string")
        .slice(0, 6)
        .map((a) => a.replace(/[\x00-\x1f<>]/g, " ").slice(0, 80));
      const { system, prompt } = clipPrompt(level, source, archetype, name, avoid);
      const raw = await generateJson<RawClip>({
        tag: "/api/listening",
        systemInstruction: system,
        prompt,
        schema: clipSchema,
        temperature: 0.8,
        // A little thinking: the line teaches grammar, so it has to be right
        thinkingBudget: 1024,
        maxOutputTokens: 3000,
        timeoutMs: 8_000,
        budgetMs: 25_000,
      });
      return NextResponse.json({
        clip: cleanClip({ ...raw, archetype, characterName: name, characterNameReading: nameReading }, level, source),
      });
    } catch (err) {
      console.warn("[/api/listening] clip fell back to a sample:", err instanceof Error ? err.message : err);
      return NextResponse.json({ clip: sampleClip(level, body.avoidId), notice: "fallback" });
    }
  }

  if (body.action === "grade") {
    const { clip } = body;
    const answer = (body.answer ?? "").slice(0, 400).trim();
    if (!clip?.kana) return NextResponse.json({ error: "Clip is required." }, { status: 400 });

    const expected = compareKana(clip.kana);
    const heardKana = answer ? await answerKana(answer, clip) : "";
    const { diff } = alignKana(expected, compareKana(heardKana));
    const score = scoreFromDiff(diff, [...expected].length);
    const base: Omit<ListeningResult, "mistakes"> = { score, diff, heardKana: compareKana(heardKana) };

    if (score === 100) return NextResponse.json({ result: { ...base, mistakes: [] } satisfies ListeningResult });
    if (!apiKey() || !answer) {
      return NextResponse.json({
        result: { ...base, mistakes: roughMistakes(diff) } satisfies ListeningResult,
        ...(apiKey() ? {} : { notice: "demo" }),
      });
    }

    try {
      const out = await generateJson<RawGrade>({
        tag: "/api/listening",
        systemInstruction: `You are ChottoBot, a kind, precise Japanese tutor checking a JLPT ${clip.level} listening exercise.
The learner heard a line and wrote down what they heard. Compare it with the real line and list the mistakes that matter,
at most 4, most important first. Ignore differences that are only kanji vs kana for the same sound, or punctuation.
For each mistake:
- youWrote: the learner's words for that part ("" if they left it out); correct: the real words as written; reading: hiragana.
- kind: "pronunciation" (a sound misheard: long vowels おう/おお, small っ, ゃゅょ, voiced ば/ぱ, ん), "verb" (wrong verb or
  verb form), "grammar" (a pattern or ending like ~てしまう, ~じゃない, ~だろう), "particle", or "vocabulary" (a different word).
- explanationEn: 1-2 short English sentences: why it is that, and how to hear it next time.
- For verb mistakes, also verbDictionary (dictionary form, e.g. 行く), verbForm (the form in the line, e.g. 行こう) and
  verbFormNameEn (e.g. "volitional (let's …)").
tipEn: one short English sentence with the single most useful listening tip for this learner.`,
        prompt: `REAL LINE: ${clip.plain}\nREADING: ${clip.kana}\nMEANING: ${clip.english}\nLEARNER WROTE: ${answer}\nLEARNER'S ANSWER READ AS: ${heardKana}`,
        schema: gradeSchema,
        temperature: 0.2,
        maxOutputTokens: 1500,
        timeoutMs: 9_000,
        budgetMs: 20_000,
      });
      const mistakes: ListeningMistake[] = (out.mistakes ?? []).slice(0, 4).map((m) => {
        const reading = toHiragana(m.reading || m.correct || "");
        return {
          youWrote: m.youWrote ?? "",
          correct: m.correct ?? "",
          reading,
          romaji: phraseRomaji(reading, m.correct ?? ""),
          kind: (MISTAKE_KINDS as string[]).includes(m.kind) ? (m.kind as MistakeKind) : "pronunciation",
          explanationEn: m.explanationEn ?? "",
          ...(m.verbDictionary && m.verbForm
            ? { verb: { dictionary: m.verbDictionary, form: m.verbForm, formNameEn: m.verbFormNameEn ?? "" } }
            : {}),
        };
      });
      return NextResponse.json({
        result: {
          ...base,
          mistakes: mistakes.length ? mistakes : roughMistakes(diff),
          ...(out.tipEn ? { tipEn: out.tipEn } : {}),
        } satisfies ListeningResult,
      });
    } catch {
      return NextResponse.json({
        result: { ...base, mistakes: roughMistakes(diff) } satisfies ListeningResult,
        notice: "fallback",
      });
    }
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
