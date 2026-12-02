"use client";

import { useState } from "react";
import {
  Volume2,
  Gauge,
  Sparkles,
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
  pronunciation: "Pronunciation & Pitch",
  grammar: "Grammar Coach",
  phrasing: "Natural Phrasing",
  translation: "How to Say It",
};

const QUICK_QUESTIONS = [
  "Why is this more natural?",
  "Give me 2 more examples",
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
        throw new Error(data.error || "Failed to fetch explanation.");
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
        err instanceof Error ? err.message : "Could not get explanation."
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
    <div className="mb-2.5 overflow-hidden rounded-xl border border-[#F97316]/30 bg-[#14171F]/95 shadow-sm">
      {/* Header strip */}
      <div className="flex items-center justify-between border-b border-[#1E2533] bg-[#F97316]/[0.07] px-3.5 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#F97316]" />
          <span className="text-[11px] font-semibold tracking-wider uppercase text-[#FDBA74]">
            {ERROR_LABELS[correction.errorType] || "Mentor Coaching"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPlayPhrase(correction.naturalJapanese)}
            className="inline-flex items-center gap-1 rounded-md border border-[#273142] bg-[#10141C] px-2 py-0.5 text-[11px] text-[#CBD5E1] hover:border-[#2DD4BF]/50 hover:text-[#2DD4BF] transition-colors"
            title="Hear natural Japanese"
          >
            <Volume2 className="h-3 w-3" />
            Listen
          </button>
          <button
            type="button"
            onClick={() => onPlayPhrase(correction.naturalJapanese, 0.75)}
            className="inline-flex items-center gap-1 rounded-md border border-[#273142] bg-[#10141C] px-2 py-0.5 text-[11px] text-[#CBD5E1] hover:border-[#2DD4BF]/50 hover:text-[#2DD4BF] transition-colors"
            title="Hear slowly (0.75x)"
          >
            <Gauge className="h-3 w-3" />
            0.75x
          </button>
        </div>
      </div>

      {/* Comparison grid */}
      <div className="grid gap-3 p-3.5 sm:grid-cols-[1fr_auto_1.2fr] sm:items-center">
        <div className="rounded-lg border border-[#1E2533] bg-[#0D1016] px-3 py-2">
          <div className="mb-1 text-[10px] font-medium tracking-wider uppercase text-[#8B92A0]">
            {isTranslation ? "You asked" : "What you said"}
          </div>
          <p
            className={`text-sm font-jp ${
              isTranslation
                ? "text-[#CBD5E1]"
                : "text-[#FCA5A5]/90 line-through decoration-[#F97316]/60"
            }`}
          >
            {correction.userSaid}
          </p>
        </div>

        <div className="hidden sm:flex justify-center text-[#475569]">
          <ArrowRight className="h-4 w-4" />
        </div>

        <div className="rounded-lg border border-[#2DD4BF]/25 bg-[#0C1618]/80 px-3 py-2">
          <div className="mb-1 text-[10px] font-medium tracking-wider uppercase text-[#2DD4BF]">
            Natural Japanese
          </div>
          <div className="text-[15px] font-medium text-[#ECEAE4]">
            <FuriganaText
              segments={correction.naturalSegments}
              fallbackText={correction.naturalJapanese}
              showFurigana={showFurigana}
            />
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#7DD3C7]/90">
            {correction.romaji}
          </div>
        </div>
      </div>

      {/* Pitch accent + English explanation */}
      <div className="space-y-2 border-t border-[#1E2533]/80 bg-[#0F131A]/70 px-3.5 py-2.5">
        {correction.pitchAccentTip && correction.pitchAccentTip.trim() && (
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-[#EAB308]/25 bg-[#EAB308]/[0.08] px-2.5 py-1 text-[11px] text-[#FDE047]">
            <span className="font-semibold uppercase tracking-wider text-[10px] text-[#EAB308]">
              Pitch
            </span>
            <span className="font-mono text-[#FEF08A]">
              {correction.pitchAccentTip}
            </span>
          </div>
        )}
        <p className="text-[13px] leading-relaxed text-[#CBD5E1]">
          {correction.explanationEn}
        </p>

        {/* Side English Q&A toggle */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setQaOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#253044] bg-[#121722] px-2.5 py-1 text-[11px] font-medium text-[#93C5FD] hover:border-[#38BDF8]/50 hover:text-[#BAE6FD] transition-colors"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            <span>
              Ask follow-up in English
              {thread.length > 0 ? ` (${Math.ceil(thread.length / 2)})` : ""}
            </span>
            {qaOpen ? (
              <ChevronUp className="h-3 w-3 opacity-75" />
            ) : (
              <ChevronDown className="h-3 w-3 opacity-75" />
            )}
          </button>
        </div>
      </div>

      {/* Dedicated English Side-Chat Section (does not disrupt main Japanese chat) */}
      {qaOpen && (
        <div className="border-t border-[#1E293B] bg-[#0B0F17] px-3.5 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-wider uppercase text-[#7DD3FC]">
              English Side Q&A · Won&apos;t interrupt Japanese chat
            </span>
          </div>

          {/* Quick-ask chips before first question */}
          {thread.length === 0 && (
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => askFollowUp(q)}
                  className="rounded-full border border-[#1E293B] bg-[#111827] px-2.5 py-1 text-[11px] text-[#94A3B8] hover:border-[#38BDF8]/40 hover:text-[#E2E8F0] transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Mini Q&A thread */}
          {thread.length > 0 && (
            <div className="mb-2.5 max-h-56 space-y-2 overflow-y-auto pr-1">
              {thread.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${
                    turn.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      turn.role === "user"
                        ? "rounded-tr-xs border border-[#1E3A5F] bg-[#0F2138] text-[#E0F2FE]"
                        : "rounded-tl-xs border border-[#1E293B] bg-[#121824] text-[#CBD5E1]"
                    }`}
                  >
                    {turn.text}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex items-center gap-1.5 text-[11px] text-[#7DD3FC]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Explaining in English…</span>
                </div>
              )}
            </div>
          )}

          {qaError && (
            <p className="mb-2 text-[11px] text-red-300">{qaError}</p>
          )}

          {/* English question input */}
          <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything in English about this grammar or phrasing…"
              className="flex-1 rounded-lg border border-[#1E293B] bg-[#090D14] px-3 py-1.5 text-xs text-[#ECEAE4] placeholder-[#5B6475] focus:border-[#38BDF8]/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!question.trim() || loading}
              className="inline-flex items-center gap-1 rounded-lg bg-[#38BDF8]/20 px-3 py-1.5 text-xs font-medium text-[#7DD3FC] ring-1 ring-[#38BDF8]/35 hover:bg-[#38BDF8]/30 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
            >
              <Send className="h-3 w-3" />
              Ask
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
