import type { FuriganaSegment, JlptLevel } from "./types";
import { clipKana, clipRomaji, type ListeningClip } from "./listening";

/* Ready-made clips for when there is no Gemini key or the model can't be reached. Every character and line here
   is original. Segments are written "word|reading" (reading only on words with kanji) and split on spaces. */

function seg(spec: string): FuriganaSegment[] {
  return spec.split(" ").map((part) => {
    const [text, reading] = part.split("|");
    return reading ? { text, reading } : { text };
  });
}

type Sample = Omit<ListeningClip, "id" | "segments" | "plain" | "kana" | "romaji"> & { spec: string };

const SAMPLES: Sample[] = [
  {
    level: "N5",
    source: "anime",
    character: { name: "Sora", nameReading: "そら", archetype: "shonen-hero", vibeEn: "Loud, kind, never gives up" },
    sceneEn: "Before the final match, Sora grins at the team.",
    spec: "大丈夫|だいじょうぶ だ ！ 一緒|いっしょ に 勝|か とう ！",
    english: "It's fine! Let's win together!",
    voice: "genki",
  },
  {
    level: "N5",
    source: "drama",
    character: { name: "Ms Mori", nameReading: "もり", archetype: "everyday", vibeEn: "A café owner, warm and unhurried" },
    sceneEn: "A regular walks in on a rainy morning.",
    spec: "いらっしゃい 。 今日|きょう は 寒|さむ い です ね 。",
    english: "Welcome. It's cold today, isn't it?",
    voice: "senpai",
  },
  {
    level: "N4",
    source: "anime",
    character: { name: "Rin", nameReading: "りん", archetype: "tsundere", vibeEn: "Sharp-tongued, secretly caring" },
    sceneEn: "Rin hands over a bento and refuses to look up.",
    spec: "べ 、 別|べつ に あなた の ため に 作|つく った ん じゃ ない から ！",
    english: "I-it's not like I made it for you or anything!",
    voice: "genki",
  },
  {
    level: "N4",
    source: "drama",
    character: { name: "Kenta", nameReading: "けんた", archetype: "everyday", vibeEn: "A new office worker, a bit nervous" },
    sceneEn: "Kenta calls his manager from the station.",
    spec: "すみません 、 電車|でんしゃ が 遅|おく れて いる ので 、 十分|じゅっぷん ぐらい 遅|おく れます 。",
    english: "Sorry, the train is running late, so I'll be about ten minutes late.",
    voice: "senpai",
  },
  {
    level: "N3",
    source: "anime",
    character: { name: "Kaito", nameReading: "かいと", archetype: "cool-senpai", vibeEn: "Quiet, always three steps ahead" },
    sceneEn: "Kaito stops a junior who wants to quit.",
    spec: "失敗|しっぱい した から って 、 諦|あきら める 理由|りゆう に は ならない だろう 。",
    english: "Failing once isn't a reason to give up, is it?",
    voice: "senpai",
  },
  {
    level: "N2",
    source: "anime",
    character: { name: "Professor Kuroba", nameReading: "くろば", archetype: "villain", vibeEn: "Polite, smiling, never in a hurry" },
    sceneEn: "The professor turns around slowly in the empty lab.",
    spec: "君|きみ たち が ここ まで 来|く る と は 、 さすが に 予想|よそう して いなかった よ 。",
    english: "I'll admit I didn't expect you to make it this far.",
    voice: "senpai",
  },
];

function build(s: Sample, i: number): ListeningClip {
  const segments = seg(s.spec);
  const kana = clipKana(segments);
  const { spec: _spec, ...rest } = s;
  void _spec;
  return {
    ...rest,
    id: `sample-${i}`,
    segments,
    plain: segments.map((x) => x.text).join(""),
    kana,
    romaji: clipRomaji(segments),
  };
}

const ORDER: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];

/** A sample at the level, or the nearest easier one; avoids the clip just played. */
export function sampleClip(level: JlptLevel, avoidId?: string): ListeningClip {
  const all = SAMPLES.map(build);
  for (let i = ORDER.indexOf(level); i >= 0; i--) {
    const pool = all.filter((c) => c.level === ORDER[i] && c.id !== avoidId);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  return all[0];
}
