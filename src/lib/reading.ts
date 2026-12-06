import type { FuriganaSegment, JlptLevel } from "./types";

/* ---------- Shared shapes for Reading Practice (読解練習) ---------- */

export type ReadingGenre = "daily-life" | "culture-news" | "workplace" | "fiction" | "random";

export const READING_GENRES: Array<{ id: ReadingGenre; title: string; jp: string }> = [
  { id: "daily-life", title: "Daily life", jp: "日常生活" },
  { id: "culture-news", title: "Culture & news", jp: "文化・ニュース" },
  { id: "workplace", title: "Workplace & keigo", jp: "職場・敬語" },
  { id: "fiction", title: "Short fiction", jp: "短編小説" },
  { id: "random", title: "Random", jp: "おまかせ" },
];

/** Longest custom topic the API accepts */
export const CUSTOM_TOPIC_MAX = 80;

export interface ReadingSentence {
  segments: FuriganaSegment[];
  plain: string;
  english: string;
}

export type QuestionKind = "main-idea" | "detail" | "nuance";

export interface ChoiceQuestion {
  kind: QuestionKind;
  question: string;
  questionEn: string;
  options: string[];
  answerIndex: number;
  explanationEn: string;
}

export interface EssayQuestion {
  prompt: string;
  promptEn: string;
  modelAnswer: string;
  keyPoints: string[];
}

export interface ReadingPassage {
  id: string;
  level: JlptLevel;
  /** "custom" when the learner typed their own topic */
  genre: Exclude<ReadingGenre, "random"> | "custom";
  /** The learner's own topic, as they typed it */
  customTopic?: string;
  title: string;
  titleEn: string;
  /** Paragraphs of sentences */
  paragraphs: ReadingSentence[][];
  choiceQuestions: ChoiceQuestion[];
  essayQuestions: EssayQuestion[];
  isDemo?: boolean;
}

export interface EssayGrade {
  score: number; // 0-10
  feedbackEn: string;
  correctedJapanese?: string;
}

/* ---------- Kana ---------- */

const KATA_START = 0x30a1;
const KATA_END = 0x30f6;

export function toHiragana(input: string): string {
  let out = "";
  for (const ch of input) {
    const code = ch.codePointAt(0)!;
    out += code >= KATA_START && code <= KATA_END ? String.fromCodePoint(code - 0x60) : ch;
  }
  return out;
}

const KANJI_RE = /[㐀-鿿豈-﫿々〆]/;
export function hasKanji(s: string): boolean {
  return KANJI_RE.test(s);
}

/** Keep hiragana, the long-vowel mark, kanji, latin letters and digits; drop punctuation and spaces. */
export function stripForCompare(s: string): string {
  return toHiragana(s.normalize("NFKC"))
    .toLowerCase()
    .replace(/[^ぁ-ゖー㐀-鿿豈-﫿々a-z0-9]/g, "");
}

/** The kana reading of one segment, falling back to its text. */
export function segmentReading(seg: FuriganaSegment): string {
  const r = seg.reading?.trim();
  return stripForCompare(r && r !== seg.text ? r : seg.text);
}

const ROMAJI_DIGRAPHS: Record<string, string> = {
  きゃ: "kya", きゅ: "kyu", きょ: "kyo", しゃ: "sha", しゅ: "shu", しょ: "sho", ちゃ: "cha", ちゅ: "chu",
  ちょ: "cho", にゃ: "nya", にゅ: "nyu", にょ: "nyo", ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo", みゃ: "mya",
  みゅ: "myu", みょ: "myo", りゃ: "rya", りゅ: "ryu", りょ: "ryo", ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  じゃ: "ja", じゅ: "ju", じょ: "jo", びゃ: "bya", びゅ: "byu", びょ: "byo", ぴゃ: "pya", ぴゅ: "pyu",
  ぴょ: "pyo", ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo", てぃ: "ti", でぃ: "di", しぇ: "she",
  ちぇ: "che", じぇ: "je", うぃ: "wi", うぇ: "we", うぉ: "wo",
};
const ROMAJI: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o", か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so", た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no", は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo", や: "ya", ゆ: "yu", よ: "yo", ら: "ra", り: "ri",
  る: "ru", れ: "re", ろ: "ro", わ: "wa", を: "o", ん: "n", が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge",
  ご: "go", ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo", だ: "da", ぢ: "ji", づ: "zu", で: "de",
  ど: "do", ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo", ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe",
  ぽ: "po", ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o", ゃ: "ya", ゅ: "yu", ょ: "yo", ゔ: "vu",
};

/** Hepburn romaji for a kana string (good enough for a reading hint). */
export function kanaToRomaji(kana: string): string {
  const s = toHiragana(kana);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const pair = s.slice(i, i + 2);
    if (ROMAJI_DIGRAPHS[pair]) {
      out += ROMAJI_DIGRAPHS[pair];
      i++;
      continue;
    }
    const ch = s[i];
    if (ch === "っ") {
      const next = ROMAJI_DIGRAPHS[s.slice(i + 1, i + 3)] ?? ROMAJI[s[i + 1]] ?? "";
      out += next.startsWith("ch") ? "t" : next.charAt(0);
      continue;
    }
    if (ch === "ー") {
      out += out.slice(-1);
      continue;
    }
    if (ch === "ん" && /^[aiueoy]/.test(ROMAJI[s[i + 1]] ?? "")) {
      out += "n'";
      continue;
    }
    out += ROMAJI[ch] ?? ch;
  }
  return out;
}

/* ---------- Pronunciation scoring ---------- */

export type WordStatus = "correct" | "close" | "missed" | "skip";

export interface ScoredWord {
  text: string;
  reading: string;
  romaji: string;
  status: WordStatus;
  /** What was heard in this word's place, in kana */
  heard: string;
}

export interface PronunciationResult {
  score: number; // 0-100
  matched: number;
  total: number;
  extra: number;
  words: ScoredWord[][]; // per paragraph
  charsPerMinute: number | null;
  pace: "slow" | "steady" | "fast" | null;
  longPauses: number;
  transcriptKana: string;
}

/**
 * Turn what the recogniser wrote (often in kanji) into kana, using the passage's own words first:
 * longest surface forms are replaced with their readings. Kanji that are left are not in the passage.
 */
export function transcriptToKana(transcript: string, passage: ReadingPassage): string {
  const dict = new Map<string, string>();
  for (const para of passage.paragraphs) {
    for (const s of para) {
      for (const seg of s.segments) {
        const surface = seg.text.trim();
        if (surface && hasKanji(surface) && seg.reading) dict.set(surface, toHiragana(seg.reading.trim()));
      }
    }
  }
  const keys = [...dict.keys()].sort((a, b) => b.length - a.length);
  let out = transcript.normalize("NFKC");
  for (const k of keys) out = out.split(k).join(dict.get(k)!);
  return stripForCompare(out);
}

interface AlignedChar {
  ok: boolean;
  heard: string;
}

/* Spellings that sound the same: the particles は・へ・を said as わ・え・お, and ぢ・づ said as じ・ず. */
const SAME_SOUND: Record<string, string> = { は: "わ", へ: "え", を: "お", ぢ: "じ", づ: "ず" };
function sameSound(a: string, b: string): boolean {
  return a === b || SAME_SOUND[a] === b || SAME_SOUND[b] === a;
}

/** Levenshtein alignment of target kana against heard kana; returns, per target char, whether it matched. */
function alignChars(target: string, heard: string): { perChar: AlignedChar[]; extra: number } {
  const t = [...target];
  const h = [...heard];
  const n = t.length;
  const m = h.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = sameSound(t[i - 1], h[j - 1]) ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const perChar: AlignedChar[] = new Array(n);
  let extra = 0;
  let i = n;
  let j = m;
  let pendingHeard = "";
  while (i > 0 || j > 0) {
    const same = i > 0 && j > 0 && sameSound(t[i - 1], h[j - 1]);
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (same ? 0 : 1)) {
      perChar[i - 1] = { ok: same, heard: h[j - 1] + pendingHeard };
      pendingHeard = "";
      i--;
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      perChar[i - 1] = { ok: false, heard: pendingHeard };
      pendingHeard = "";
      i--;
    } else {
      pendingHeard = h[j - 1] + pendingHeard;
      extra++;
      j--;
    }
  }
  return { perChar, extra };
}

/** Expected reading speed for a learner reading aloud, in kana per minute. */
const PACE_RANGE: Record<JlptLevel, [number, number]> = {
  N5: [110, 260],
  N4: [130, 290],
  N3: [150, 320],
  N2: [170, 350],
  N1: [190, 380],
};

export function scorePronunciation(
  passage: ReadingPassage,
  transcriptKana: string,
  durationMs: number | null,
  longPauses: number
): PronunciationResult {
  // Flatten the passage into words with their kana, remembering where each one sits
  const flat: Array<{ p: number; text: string; reading: string }> = [];
  for (const [p, para] of passage.paragraphs.entries()) {
    for (const s of para) {
      for (const seg of s.segments) flat.push({ p, text: seg.text, reading: segmentReading(seg) });
    }
  }
  const target = flat.map((w) => w.reading).join("");
  const { perChar, extra } = alignChars(target, transcriptKana);

  const words: ScoredWord[][] = passage.paragraphs.map(() => []);
  let cursor = 0;
  let matched = 0;
  for (const w of flat) {
    const len = [...w.reading].length;
    if (len === 0) {
      words[w.p].push({ text: w.text, reading: "", romaji: "", status: "skip", heard: "" });
      continue;
    }
    const slice = perChar.slice(cursor, cursor + len);
    cursor += len;
    const ok = slice.filter((c) => c.ok).length;
    matched += ok;
    const ratio = ok / len;
    const status: WordStatus = ratio === 1 ? "correct" : ratio >= 0.5 ? "close" : "missed";
    words[w.p].push({
      text: w.text,
      reading: w.reading,
      romaji: kanaToRomaji(w.reading),
      status,
      heard: slice.map((c) => c.heard).join(""),
    });
  }

  const total = [...target].length;
  // Extra sounds the passage doesn't have cost a little, so mumbling over everything doesn't score high
  const raw = total === 0 ? 0 : (matched - extra * 0.25) / total;
  const score = Math.max(0, Math.min(100, Math.round(raw * 100)));

  let charsPerMinute: number | null = null;
  let pace: PronunciationResult["pace"] = null;
  if (durationMs && durationMs > 1500 && transcriptKana.length > 0) {
    charsPerMinute = Math.round(([...transcriptKana].length / durationMs) * 60_000);
    const [lo, hi] = PACE_RANGE[passage.level];
    pace = charsPerMinute < lo ? "slow" : charsPerMinute > hi ? "fast" : "steady";
  }

  return { score, matched, total, extra, words, charsPerMinute, pace, longPauses, transcriptKana };
}

export function paceFeedback(r: PronunciationResult): string {
  const pauses =
    r.longPauses === 0
      ? "No long pauses."
      : r.longPauses === 1
        ? "One long pause."
        : `${r.longPauses} long pauses.`;
  if (!r.pace || r.charsPerMinute === null) return `Read for a few seconds or more to see your pace. ${pauses}`;
  const rate = `${r.charsPerMinute} kana a minute`;
  if (r.pace === "slow") return `${rate}: slow but careful. Read it again and let the phrases join up. ${pauses}`;
  if (r.pace === "fast") return `${rate}: quick. Slow down a little so each mora is clear. ${pauses}`;
  return `${rate}: a steady pace for this level. ${pauses}`;
}

export function passagePlain(passage: ReadingPassage): string {
  return passage.paragraphs.map((para) => para.map((s) => s.plain).join("")).join("\n");
}

/* ---------- Furigana tidy-up ---------- */

const KANA_RE = /^[ぁ-ゟ゠-ヿー]$/;

/**
 * Models sometimes give a reading for the kanji only (お疲れ → つかれ) instead of the whole word (おつかれ).
 * Returns the reading of the whole segment, adding back kana around the kanji when they are missing.
 */
export function fullReading(text: string, reading: string): string {
  const r = toHiragana(reading.trim());
  const chars = [...text];
  let pre = "";
  for (const c of chars) {
    if (!KANA_RE.test(c)) break;
    pre += toHiragana(c);
  }
  let post = "";
  for (let i = chars.length - 1; i >= pre.length; i--) {
    if (!KANA_RE.test(chars[i])) break;
    post = toHiragana(chars[i]) + post;
  }
  return (r.startsWith(pre) ? "" : pre) + r + (r.endsWith(post) ? "" : post);
}

/** Splits a segment so furigana sits over its kanji only: 食べます/たべます → 食(た) + べます. */
export function rubyParts(text: string, reading: string): Array<{ text: string; reading?: string }> {
  // Punctuation stuck to either end (皆様、) stays outside the ruby
  const m = text.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
  if (m && (m[1] || m[3]) && m[2]) {
    return [
      ...(m[1] ? [{ text: m[1] }] : []),
      ...rubyParts(m[2], reading.replace(/[^\p{L}\p{N}]/gu, "")),
      ...(m[3] ? [{ text: m[3] }] : []),
    ];
  }
  const chars = [...text];
  const r = [...toHiragana(reading)];
  let a = 0;
  while (a < chars.length - 1 && a < r.length && KANA_RE.test(chars[a]) && toHiragana(chars[a]) === r[a]) a++;
  let b = 0;
  while (
    b < chars.length - a - 1 &&
    b < r.length - a &&
    KANA_RE.test(chars[chars.length - 1 - b]) &&
    toHiragana(chars[chars.length - 1 - b]) === r[r.length - 1 - b]
  )
    b++;
  const core = chars.slice(a, chars.length - b).join("");
  const coreReading = r.slice(a, r.length - b).join("");
  if (!coreReading) return [{ text }];
  const parts: Array<{ text: string; reading?: string }> = [];
  if (a) parts.push({ text: chars.slice(0, a).join("") });
  parts.push({ text: core, reading: coreReading });
  if (b) parts.push({ text: chars.slice(chars.length - b).join("") });
  return parts;
}
