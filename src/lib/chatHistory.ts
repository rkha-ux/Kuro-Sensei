import type { JlptLevel, SpeechRegister, TutorMessage } from "./types";

/**
 * Saved conversations, kept in this browser's localStorage (ChottoBot has no accounts or database).
 * Every read and write is wrapped so a private window or blocked storage just means "no history".
 */
export interface SavedChat {
  id: string;
  title: string;
  /** Set when the user renamed the chat, so new messages don't overwrite their title */
  titleLocked?: boolean;
  topicId: string;
  customTopic: string;
  register: SpeechRegister;
  jlptLevel: JlptLevel;
  createdAt: number;
  updatedAt: number;
  messages: TutorMessage[];
}

const STORAGE_KEY = "chottobot.chats.v1";
const MAX_CHATS = 60;

export function newChatId(): string {
  return `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadChats(): SavedChat[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedChat[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && typeof c.id === "string" && Array.isArray(c.messages))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveChats(chats: SavedChat[]): void {
  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // Storage full or blocked: drop the oldest half and try once more, then give up quietly
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(sorted.slice(0, Math.ceil(sorted.length / 2)))
      );
    } catch {
      // nothing else to do
    }
  }
}

/** A chat is worth saving once the learner has said something. */
export function hasUserTurn(messages: TutorMessage[]): boolean {
  return messages.some((m) => m.role === "user");
}

/** Title from the learner's first message, like other chat apps. */
export function titleFromMessages(messages: TutorMessage[], fallback: string): string {
  const first = messages.find((m) => m.role === "user")?.plainText.trim();
  if (!first || first.startsWith("Voice message (")) return fallback;
  const oneLine = first.replace(/\s+/g, " ");
  return oneLine.length > 42 ? `${oneLine.slice(0, 41)}…` : oneLine;
}

export type HistoryGroup = "Today" | "Yesterday" | "Previous 7 days" | "Older";

export function groupForTime(time: number, now = Date.now()): HistoryGroup {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const today = startOfToday.getTime();
  const day = 24 * 60 * 60 * 1000;
  if (time >= today) return "Today";
  if (time >= today - day) return "Yesterday";
  if (time >= today - 7 * day) return "Previous 7 days";
  return "Older";
}

export function formatChatTime(time: number, now = Date.now()): string {
  const d = new Date(time);
  const group = groupForTime(time, now);
  if (group === "Today" || group === "Yesterday") {
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
