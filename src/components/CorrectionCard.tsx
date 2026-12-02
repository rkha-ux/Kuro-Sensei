"use client";

import { useState } from "react";
import {
  Volume2,
  Gauge,
  ArrowRight,
  MessageSquareText,
  ChevronDown,
  ChevronUp,
  Send,
  Loader2,
} from "lucide-react";
import type { CorrectionData, JlptLevel, SpeechRegister } from "@/lib/types";
import { FuriganaText } from "./FuriganaText";

interface ExplainTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface CorrectionCardProps {
  correction: CorrectionData;
  showFurigana: boolean;
  jlptLevel: JlptLevel;
  register: SpeechRegister;
  onPlayPhrase: (text: string, speed?: number) => void;
}

const ERROR_LABELS: Record<CorrectionData["errorType"], string> = {
  pronunciation: "Pronunciation",
  grammar: "Grammar",
  phrasing: "Phrasing",
  translation: "How to say it",
};

const QUICK_QUESTIONS = [
  "Why is this more natural?",
  "Give me two more examples",
  "How does this change in casual vs formal?",
];

export function CorrectionCard({
  correction,
  showFurigana,
  jlptLevel,
  register,
  onPlayPhrase,
}: CorrectionCardProps) {
  const isTranslation = correction.errorType === "translation";

  const [qaOpen, setQaOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [thread, setThread] = useState<ExplainTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);

  const askFollowUp = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || loading) return;

    setQaOpen(true);
    setQuestion("");
    setQaError(null);

    const userTurn: ExplainTurn = {
      id: `q-${Date.now()}`,
      role: "user",
      text: q,
    };
    const nextThread = [...thread, userTurn];
    setThread(nextThread);
    setLoading(true);

    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          correction,
          thread: thread.map((t) => ({ role: t.role, text: t.text })),
          register,
          jlptLevel,
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || "Couldn't load an explanation.");
      }
      setThread((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.answer!,
        },
      ]);
    } catch (err) {
      setQaError(
        err instanceof Error ? err.message : "Couldn't load an explanation."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askFollowUp(question);
  };

  return (
    <section className="overflow-hidden rounded-[20px] bg-surface" aria-label="Correction">
      {/* Header: the kind of fix and the two ways to hear it */}
      <header className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
        <h3 className="flex items-center gap-2 text-sm font-medium text-ink">
          <span className="h-1.5 w-1.5 rounded-full bg-negative" />
          {ERROR_LABELS[correction.errorType] || "Correction"}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPlayPhrase(correction.naturalJapanese)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-control px-3 text-[13px] font-medium text-ink transition-colors hover:bg-raised"
            title="Play the corrected sentence"
          >
            <Volume2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            Listen
          </button>
          <button
            type="button"
            onClick={() => onPlayPhrase(correction.naturalJapanese, 0.75)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-control px-3 tabular-nums text-[13px] text-ink transition-colors hover:bg-raised"
            title="Play slowly (0.75x)"
          >
            <Gauge className="h-3.5 w-3.5" strokeWidth={1.5} />
            0.75x
          </button>
        </div>
      </header>

      {/* What you said, then the natural Japanese */}
      <div className="grid gap-2 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.3fr)] sm:items-stretch">
        <div className="rounded-2xl bg-raised px-4 py-3">
          <p className="mb-1 text-[13px] text-faint">
            {isTranslation ? "You asked" : "What you said"}
          </p>
          <p
            className={`font-jp text-[15px] ${
              isTranslation
                ? "text-ink"
                : "text-muted line-through decoration-negative/80"
            }`}
          >
            {correction.userSaid}
          </p>
        </div>

        <div className="hidden items-center justify-center text-faint sm:flex">
          <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
        </div>

        <div className="rounded-2xl bg-raised px-4 py-3">
          <p className="mb-1 text-[13px] text-faint">Natural Japanese</p>
          <div className="text-[17px] font-medium text-ink">
            <FuriganaText
              segments={correction.naturalSegments}
              fallbackText={correction.naturalJapanese}
              showFurigana={showFurigana}
            />
          </div>
          <p className="mt-1 tabular-nums text-[13px] text-faint">{correction.romaji}</p>
        </div>
      </div>

      {/* Pitch accent and the English explanation */}
      <div className="space-y-3 px-5 pb-4">
        {correction.pitchAccentTip && correction.pitchAccentTip.trim() && (
          <p className="inline-flex flex-wrap items-center gap-2 rounded-full bg-raised px-3 py-1 text-[13px]">
            <span className="text-faint">Pitch</span>
            <span className="tabular-nums text-ink">{correction.pitchAccentTip}</span>
          </p>
        )}
        <p className="text-sm leading-6 text-muted">{correction.explanationEn}</p>

        <button
          type="button"
          aria-expanded={qaOpen}
          onClick={() => setQaOpen((v) => !v)}
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-0 text-[13px] font-medium text-ink underline-offset-4 hover:underline"
        >
          <MessageSquareText className="h-4 w-4" strokeWidth={1.5} />
          <span>
            Ask a question
            {thread.length > 0 ? ` (${Math.ceil(thread.length / 2)})` : ""}
          </span>
          {qaOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-faint" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-faint" />
          )}
        </button>
      </div>

      {/* English side chat, kept out of the main Japanese conversation */}
      {qaOpen && (
        <div className="border-t border-line px-5 py-4">
          <p className="mb-3 text-[13px] text-faint">
            Questions in English · kept out of the main chat
          </p>

          {thread.length === 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => askFollowUp(q)}
                  className="rounded-full border border-control px-3 py-1.5 text-[13px] text-muted transition-colors hover:bg-raised hover:text-ink disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {thread.length > 0 && (
            <div className="mb-3 max-h-56 space-y-2 overflow-y-auto pr-1">
              {thread.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${turn.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-[13px] leading-5 ${
                      turn.role === "user"
                        ? "rounded-tr-md bg-raised text-ink"
                        : "rounded-tl-md bg-ground text-muted"
                    }`}
                  >
                    {turn.text}
                  </div>
                </div>
              ))}
              {loading && (
                <p className="flex items-center gap-1.5 text-[13px] text-faint">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Writing an answer…
                </p>
              )}
            </div>
          )}

          {qaError && <p className="mb-2 text-xs text-negative">{qaError}</p>}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about this grammar or wording"
              aria-label="Your question in English"
              className="h-10 min-w-0 flex-1 rounded-full border border-control bg-ground px-4 text-sm text-ink placeholder-faint focus:border-ink focus:outline-none"
            />
            <button
              type="submit"
              disabled={!question.trim() || loading}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-raised px-4 text-sm font-medium text-ink transition-colors hover:bg-control disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
              Ask
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
