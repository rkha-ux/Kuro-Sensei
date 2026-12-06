import type { FuriganaSegment, JlptLevel, VoicePresetId } from "./types";
import { kanaToRomaji, segmentReading, stripForCompare, toHiragana } from "./reading";

/* Listening practice (聞き取り). ChottoBot writes one original line for an invented anime or drama character,
   voices it, and the learner writes down what they heard. The score is how much of the line's sound they got:
   both sides are compared as hiragana, so writing 食べた or たべた counts the same. */

export type ClipSource = "anime" | "drama" | "random";

export type Archetype =
  | "shonen-hero"
  | "cool-senpai"
  | "tsundere"
  | "gentle-heroine"
  | "rival"
  | "comic-sidekick"
  | "villain"
  | "everyday";

export const CLIP_SOURCES: Array<{ id: ClipSource; title: string; jp: string }> = [
  { id: "anime", title: "Anime", jp: "アニメ" },
  { id: "drama", title: "Drama & daily life", jp: "ドラマ・日常" },
  { id: "random", title: "Random", jp: "おまかせ" },
];

export const ARCHETYPES: Record<Archetype, { title: string; voice: VoicePresetId }> = {
  "shonen-hero": { title: "Shōnen hero", voice: "genki" },
  "cool-senpai": { title: "Cool senpai", voice: "senpai" },
  tsundere: { title: "Tsundere", voice: "genki" },
  "gentle-heroine": { title: "Gentle soul", voice: "genki" },
  rival: { title: "Rival", voice: "senpai" },
  "comic-sidekick": { title: "Comic sidekick", voice: "mascot" },
  villain: { title: "Villain", voice: "senpai" },
  everyday: { title: "Everyday", voice: "senpai" },
};

export interface ListeningClip {
  id: string;
  level: JlptLevel;
  source: Exclude<ClipSource, "random">;
  character: { name: string; nameReading?: string; archetype: Archetype; vibeEn: string };
  /** One line of English setting the scene, shown before playing */
  sceneEn: string;
  segments: FuriganaSegment[];
  /** The line as written, with kanji */
  plain: string;
  /** The line's reading in hiragana: what the score is measured against */
  kana: string;
  romaji: string;
  english: string;
  voice: VoicePresetId;
}

export type MistakeKind = "pronunciation" | "verb" | "grammar" | "particle" | "vocabulary";

export interface ListeningMistake {
  /** What the learner wrote for this part ("" if they left it out) */
  youWrote: string;
  /** The correct words, as written */
  correct: string;
  /** Reading of the correct words in hiragana */
  reading: string;
  romaji: string;
  kind: MistakeKind;
  explanationEn: string;
  /** For verbs: the dictionary form, and the form used in the line */
  verb?: { dictionary: string; form: string; formNameEn: string };
}

export type DiffOp = { op: "ok" | "miss" | "extra" | "wrong"; expected: string; got: string };

export interface ListeningResult {
  /** 0-100: share of the line's sounds written correctly */
  score: number;
  diff: DiffOp[];
  /** How the learner's answer reads, in hiragana */
  heardKana: string;
  mistakes: ListeningMistake[];
  tipEn?: string;
}

export const MISTAKE_LABEL: Record<MistakeKind, string> = {
  pronunciation: "Sound",
  verb: "Verb",
  grammar: "Grammar",
  particle: "Particle",
  vocabulary: "Word",
};

/** Hiragana of a clip's line, from its segments: the source of truth for scoring. */
export function clipKana(segments: FuriganaSegment[]): string {
  return segments.map(segmentReading).join("");
}

/** Kana only, for comparing: hiragana, no punctuation or spaces, kanji left out. */
export function compareKana(s: string): string {
  return stripForCompare(toHiragana(s)).replace(/[^ぁ-ゖー]/g, "");
}

/** Character-level alignment of the learner's kana against the line's kana (Levenshtein with a traceback). */
export function alignKana(expected: string, got: string): { distance: number; diff: DiffOp[] } {
  const a = [...expected];
  const b = [...got];
  const n = a.length;
  const m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array<number>(m + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  const ops: DiffOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      ops.push({ op: a[i - 1] === b[j - 1] ? "ok" : "wrong", expected: a[i - 1], got: b[j - 1] });
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      ops.push({ op: "miss", expected: a[i - 1], got: "" });
      i--;
    } else {
      ops.push({ op: "extra", expected: "", got: b[j - 1] });
      j--;
    }
  }
  ops.reverse();
  // Merge runs of the same op so the UI shows chunks, not single characters
  const merged: DiffOp[] = [];
  for (const o of ops) {
    const last = merged[merged.length - 1];
    if (last && last.op === o.op) {
      last.expected += o.expected;
      last.got += o.got;
    } else merged.push({ ...o });
  }
  return { distance: d[n][m], diff: merged };
}

/** Accuracy 0-100: the share of the line's sounds written correctly, minus a quarter point for each extra sound,
    so a long guess around a few right words still gets some credit but can't beat a clean answer. */
export function scoreFromDiff(diff: DiffOp[], expectedLength: number): number {
  if (expectedLength === 0) return 0;
  let ok = 0;
  let extra = 0;
  for (const d of diff) {
    if (d.op === "ok") ok += [...d.expected].length;
    else if (d.op === "extra") extra += [...d.got].length;
    else if (d.op === "wrong") extra += Math.max(0, [...d.got].length - [...d.expected].length);
  }
  return Math.max(0, Math.min(100, Math.round((100 * (ok - 0.25 * extra)) / expectedLength)));
}

/** Romaji with spaces between words, and the particles は/へ/を read as wa/e/o. */
export function clipRomaji(segments: FuriganaSegment[]): string {
  return segments
    .map((seg) => {
      if (seg.text === "は") return "wa";
      if (seg.text === "へ") return "e";
      if (seg.text === "を") return "o";
      return phraseRomaji(segmentReading(seg), seg.text).trim();
    })
    .filter((r) => r && /[a-z]/i.test(r))
    .join(" ");
}

/** Romaji for a phrase in a mistake card, with a trailing particle は read as wa. */
export function phraseRomaji(reading: string, correct: string): string {
  const r = kanaToRomaji(reading);
  return correct.length > 1 && /[はへ]$/.test(correct) && /[はへ]$/.test(reading)
    ? r.replace(/(ha|he)$/, (m) => (m === "ha" ? " wa" : " e"))
    : r;
}

/** Without a model: one "sound" mistake per wrong or missing chunk, with its reading and romaji. */
export function roughMistakes(diff: DiffOp[]): ListeningMistake[] {
  return diff
    .filter((o) => o.op === "wrong" || o.op === "miss")
    .slice(0, 4)
    .map((o) => ({
      youWrote: o.got,
      correct: o.expected,
      reading: o.expected,
      romaji: kanaToRomaji(o.expected),
      kind: "pronunciation" as const,
      explanationEn: o.got
        ? `You wrote 「${o.got}」 (${kanaToRomaji(o.got)}), but the line says 「${o.expected}」 (${kanaToRomaji(o.expected)}).`
        : `You missed 「${o.expected}」 (${kanaToRomaji(o.expected)}). Replay that part slowly.`,
    }));
}

export function scoreLabel(score: number): { jp: string; en: string } {
  if (score >= 95) return { jp: "完璧！", en: "Perfect" };
  if (score >= 80) return { jp: "すごい！", en: "Great ear" };
  if (score >= 60) return { jp: "いいね", en: "Nearly there" };
  if (score >= 30) return { jp: "もう少し", en: "Keep going" };
  return { jp: "もう一回", en: "Try it again" };
}

/* ---------- session score, kept in this browser ---------- */

export interface ListeningStats {
  clips: number;
  totalScore: number;
  bestScore: number;
  /** Clips in a row scored 80 or more */
  streak: number;
  bestStreak: number;
}

export const EMPTY_STATS: ListeningStats = { clips: 0, totalScore: 0, bestScore: 0, streak: 0, bestStreak: 0 };

export function addToStats(s: ListeningStats, score: number): ListeningStats {
  const streak = score >= 80 ? s.streak + 1 : 0;
  return {
    clips: s.clips + 1,
    totalScore: s.totalScore + score,
    bestScore: Math.max(s.bestScore, score),
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
  };
}
