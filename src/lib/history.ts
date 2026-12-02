// Kuro's conversation history: the home screen renders every figure from these rows.
// Totals are computed here, never typed in, and the figures that must agree are asserted.

export type CorrectionKind = "particle" | "verb" | "pitch" | "word";

export interface Correction {
  kind: CorrectionKind;
  said: string;
  fixed: string;
  note: string;
}

export interface Conversation {
  id: string;
  start: string; // local time, ISO without zone
  topic: string;
  subject: string;
  level: "N5" | "N4" | "N3" | "N2" | "N1";
  register: "Casual" | "Formal";
  minutes: number;
  turns: number;
  corrections: Correction[];
}

export interface HistoryFile {
  updated: string;
  today: string; // YYYY-MM-DD
  goalMinutes: number;
  suggested: { topic: string; subject: string; register: "Casual" | "Formal" };
  conversations: Conversation[];
}

export const KIND_LABEL: Record<CorrectionKind, string> = {
  particle: "Particles",
  verb: "Verb forms",
  pitch: "Pitch accent",
  word: "Word choice",
};

const DAY_MS = 86_400_000;
const dayKey = (iso: string) => iso.slice(0, 10);
const addDays = (key: string, n: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export interface Summary {
  conversations: Conversation[]; // newest first
  goal: number;
  todayMinutes: number;
  toGoal: number;
  streak: number;
  days: { key: string; label: string; minutes: number }[]; // the last 14 days, oldest first
  windowMinutes: number;
  totalMinutes: number;
  practisedDays: number;
  corrections: number;
  byKind: { kind: CorrectionKind; label: string; count: number }[]; // largest first
  topKind: { kind: CorrectionKind; label: string; count: number } | null;
  practise: (Correction & { from: string })[]; // the newest correction of each of the three largest kinds
  mostFixes: Conversation | null; // the talk with the most corrections (the newest on a tie)
  updated: string;
}

export function summarise(file: HistoryFile, windowDays = 14): Summary {
  const conversations = [...file.conversations].sort((a, b) => b.start.localeCompare(a.start));
  const today = file.today;

  const days = Array.from({ length: windowDays }, (_, i) => {
    const key = addDays(today, i - (windowDays - 1));
    const minutes = conversations.filter((c) => dayKey(c.start) === key).reduce((s, c) => s + c.minutes, 0);
    const d = new Date(`${key}T00:00:00Z`);
    const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    return { key, label, minutes };
  });

  const todayMinutes = days[days.length - 1].minutes;
  const windowMinutes = days.reduce((s, d) => s + d.minutes, 0);
  const practisedDays = days.filter((d) => d.minutes > 0).length;

  let streak = 0;
  for (let i = days.length - 1; i >= 0 && days[i].minutes > 0; i--) streak++;

  const all = conversations.flatMap((c) => c.corrections.map((x) => ({ ...x, from: c.id })));
  const kinds = Object.keys(KIND_LABEL) as CorrectionKind[];
  const byKind = kinds
    .map((kind) => ({ kind, label: KIND_LABEL[kind], count: all.filter((x) => x.kind === kind).length }))
    .sort((a, b) => b.count - a.count);

  // newest first, so find() returns the latest correction of a kind
  const practise = byKind
    .filter((k) => k.count > 0)
    .slice(0, 3)
    .map((k) => all.find((x) => x.kind === k.kind)!)
    .filter(Boolean);

  const s: Summary = {
    conversations,
    goal: file.goalMinutes,
    todayMinutes,
    toGoal: Math.max(0, file.goalMinutes - todayMinutes),
    streak,
    days,
    windowMinutes,
    totalMinutes: conversations.reduce((t, c) => t + c.minutes, 0),
    practisedDays,
    corrections: all.length,
    byKind,
    topKind: byKind[0]?.count ? byKind[0] : null,
    practise,
    mostFixes: conversations.reduce<Conversation | null>((m, c) => (!m || c.corrections.length > m.corrections.length ? c : m), null),
    updated: file.updated,
  };

  // the figures shown in two places must agree
  const inWindow = conversations.filter((c) => dayKey(c.start) >= days[0].key && dayKey(c.start) <= today);
  console.assert(
    inWindow.reduce((t, c) => t + c.minutes, 0) === s.windowMinutes,
    "minutes per day do not sum to the conversations' minutes",
  );
  console.assert(
    s.byKind.reduce((t, k) => t + k.count, 0) === s.corrections,
    "corrections by kind do not sum to the total",
  );
  console.assert(s.todayMinutes + s.toGoal === Math.max(s.goal, s.todayMinutes), "today plus what is left is not the goal");

  return s;
}

export function timeOf(iso: string) {
  return iso.slice(11, 16);
}

export function whenLabel(iso: string, today: string) {
  const key = dayKey(iso);
  if (key === today) return "Today";
  if (key === addDays(today, -1)) return "Yesterday";
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
