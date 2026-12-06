"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Ear, Eye, Loader2, Play, RefreshCw, Snail, Square } from "lucide-react";
import { ChottoMark } from "@/components/ChottoMark";
import { AppNav } from "@/components/AppNav";
import { FuriganaText } from "@/components/FuriganaText";
import { useVoiceOutput } from "@/hooks/useVoiceOutput";
import type { JlptLevel } from "@/lib/types";
import {
  ARCHETYPES,
  CLIP_SOURCES,
  EMPTY_STATS,
  MISTAKE_LABEL,
  addToStats,
  scoreLabel,
  type ClipSource,
  type ListeningClip,
  type ListeningResult,
  type ListeningStats,
} from "@/lib/listening";

/* Listening practice (聞き取り). Same system as the reading screen: ground #111, panels #1c1c1c, nested #2a2a2a,
   the selected pill brighter, the primary an inverted white pill, bronze only on data (furigana, the score). */

const COLUMN = "mx-auto w-full max-w-[1168px] px-4 sm:px-6";
const LEVELS: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];
const TRACK = "grid gap-1 rounded-full bg-surface p-1";
const SEG = "h-11 rounded-full text-[13px] font-medium transition-colors sm:h-9";
const SEG_ON = "bg-raised text-ink";
const SEG_OFF = "text-faint hover:text-ink";
const PRIMARY =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-ground transition-[background-color,transform] hover:bg-white active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-control px-4 text-sm font-medium text-ink transition-[background-color,transform] hover:bg-surface active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
const STATS_KEY = "chottobot.listen.stats";

export function ListeningPractice() {
  const [level, setLevel] = useState<JlptLevel>("N5");
  const [source, setSource] = useState<ClipSource>("anime");
  const [clip, setClip] = useState<ListeningClip | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [plays, setPlays] = useState(0);
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<ListeningResult | null>(null);
  const [showFurigana, setShowFurigana] = useState(true);
  const [stats, setStats] = useState<ListeningStats>(EMPTY_STATS);
  // The last few lines heard, so the next clip is about something else
  const recentRef = useRef<string[]>([]);
  const answerRef = useRef<HTMLTextAreaElement | null>(null);
  const clipRef = useRef<HTMLDivElement | null>(null);

  const voice = useVoiceOutput({ engine: "auto", preset: clip?.voice ?? "senpai", speed: 1 });

  useEffect(() => {
    try {
      const l = localStorage.getItem("chottobot.listen.level") as JlptLevel | null;
      const s = localStorage.getItem("chottobot.listen.source") as ClipSource | null;
      if (l && LEVELS.includes(l)) setLevel(l);
      if (s && CLIP_SOURCES.some((x) => x.id === s)) setSource(s);
      const saved = JSON.parse(localStorage.getItem(STATS_KEY) ?? "null");
      if (saved && typeof saved.clips === "number") setStats({ ...EMPTY_STATS, ...saved });
    } catch {
      /* storage blocked */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("chottobot.listen.level", level);
      localStorage.setItem("chottobot.listen.source", source);
    } catch {
      /* storage blocked */
    }
  }, [level, source]);

  const saveStats = (next: ListeningStats) => {
    setStats(next);
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
  };

  const newClip = useCallback(async () => {
    voice.stop();
    setLoading(true);
    setNotice(null);
    setResult(null);
    setAnswer("");
    setPlays(0);
    try {
      const res = await fetch("/api/listening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clip", level, source, avoid: recentRef.current, avoidId: clip?.id, lastArchetype: clip?.character.archetype }),
      });
      const data = (await res.json()) as { clip?: ListeningClip; notice?: string; error?: string };
      if (!data.clip) throw new Error(data.error || "No clip");
      setClip(data.clip);
      recentRef.current = [data.clip.plain, ...recentRef.current.filter((l) => l !== data.clip!.plain)].slice(0, 6);
      if (data.notice === "demo") setNotice("Demo mode: ready-made clips. Add a Gemini key for a new scene every time.");
      else if (data.notice === "fallback") setNotice("Gemini was busy, so this is one of the ready-made clips.");
      requestAnimationFrame(() => clipRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch {
      setNotice("Couldn't load a clip. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [voice, level, source, clip]);

  const play = (slow: boolean) => {
    if (!clip) return;
    if (voice.isSpeaking) {
      voice.stop();
      return;
    }
    setPlays((n) => n + 1);
    void voice.speakSingle(clip.plain, "ja", slow ? 0.7 : 1);
    if (!result) answerRef.current?.focus({ preventScroll: true });
  };

  const check = async () => {
    if (!clip || grading) return;
    voice.stop();
    setGrading(true);
    try {
      const res = await fetch("/api/listening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "grade", clip, answer }),
      });
      const data = (await res.json()) as { result?: ListeningResult; notice?: string };
      if (!data.result) throw new Error("No result");
      setResult(data.result);
      saveStats(addToStats(stats, data.result.score));
      if (data.notice === "fallback") setNotice("Gemini was busy, so the mistakes below are a rough sound-by-sound check.");
    } catch {
      setNotice("Couldn't check your answer. Try again in a moment.");
    } finally {
      setGrading(false);
    }
  };

  const reveal = () => {
    if (!clip) return;
    setResult({ score: 0, diff: [{ op: "miss", expected: clip.kana, got: "" }], heardKana: "", mistakes: [] });
    saveStats(addToStats(stats, 0));
  };

  const average = stats.clips ? Math.round(stats.totalScore / stats.clips) : 0;

  return (
    <div className="flex min-h-dvh flex-col bg-ground text-ink">
      <header className="sticky top-0 z-20 shrink-0 bg-ground">
        <div className={`${COLUMN} flex h-14 items-center justify-between gap-3`}>
          <div className="flex min-w-0 items-center gap-3">
            <a href="/" className="flex items-center gap-2.5" aria-label="ChottoBot home">
              <ChottoMark />
              <span className="hidden text-[15px] font-semibold tracking-[-0.01em] text-ink sm:inline">ChottoBot</span>
            </a>
            <AppNav current="listen" />
          </div>
        </div>
      </header>

      <main className={`${COLUMN} flex-1 pb-16 pt-5`}>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)] lg:items-start">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
              Listening <span className="font-jp text-faint">聞き取り</span>
            </h1>
            <p className="mt-1 max-w-[60ch] text-[14px] text-muted">
              A character says one line. Write down exactly what you hear, in kana or kanji. You&apos;re scored on how
              much of the sound you caught.
            </p>

            <section className="mt-5 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
              <div className={`${TRACK} grid-cols-5`} role="radiogroup" aria-label="JLPT level">
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="radio"
                    aria-checked={level === l}
                    onClick={() => setLevel(l)}
                    className={`${SEG} px-3 ${level === l ? SEG_ON : SEG_OFF}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className={`${TRACK} grid-cols-3`} role="radiogroup" aria-label="Kind of scene">
                {CLIP_SOURCES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={source === s.id}
                    onClick={() => setSource(s.id)}
                    className={`${SEG} truncate px-2 ${source === s.id ? SEG_ON : SEG_OFF}`}
                  >
                    {s.id === "drama" ? "Drama" : s.title}
                  </button>
                ))}
              </div>
              <button type="button" onClick={newClip} disabled={loading} className={PRIMARY}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
                {clip ? "New clip" : "Get a clip"}
              </button>
            </section>

            {notice && (
              <p className="mt-3 rounded-2xl bg-warn-bg px-4 py-2.5 text-[13px] text-warn" role="status">
                {notice}
              </p>
            )}

            <div ref={clipRef} className="scroll-mt-20">
              {loading ? (
                <ClipSkeleton />
              ) : !clip ? (
                <EmptyState onStart={newClip} />
              ) : (
                <>
                  <ClipCard clip={clip} plays={plays} speaking={voice.isSpeaking} onPlay={play} />

                  {!result ? (
                    <div className="mt-4 rounded-[20px] bg-surface p-5 sm:p-6">
                      <label htmlFor="listen-answer" className="text-[13px] font-medium text-muted">
                        What did {clip.character.name} say?
                      </label>
                      <textarea
                        id="listen-answer"
                        ref={answerRef}
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            if (answer.trim()) void check();
                          }
                        }}
                        rows={2}
                        maxLength={400}
                        lang="ja"
                        placeholder="聞こえたとおりに書いてね…"
                        className="mt-2 w-full resize-none rounded-2xl bg-raised px-4 py-3 font-jp text-[18px] leading-relaxed text-ink placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      />
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button type="button" onClick={check} disabled={!answer.trim() || grading} className={PRIMARY}>
                          {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          Check my answer
                        </button>
                        <button type="button" onClick={reveal} disabled={grading} className={SECONDARY}>
                          <Eye className="h-4 w-4" strokeWidth={1.75} />
                          Show the line
                        </button>
                        <span className="text-[12px] text-faint">Enter to check · Shift+Enter for a new line</span>
                      </div>
                    </div>
                  ) : (
                    <ResultPanel
                      clip={clip}
                      answer={answer}
                      result={result}
                      showFurigana={showFurigana}
                      onToggleFurigana={() => setShowFurigana((v) => !v)}
                      onPlay={() => play(false)}
                      onNext={newClip}
                    />
                  )}
                </>
              )}
            </div>
          </div>

          <StatsPanel stats={stats} average={average} onReset={() => saveStats(EMPTY_STATS)} />
        </div>
      </main>
    </div>
  );
}

/* ---------- pieces ---------- */

function ClipCard({
  clip,
  plays,
  speaking,
  onPlay,
}: {
  clip: ListeningClip;
  plays: number;
  speaking: boolean;
  onPlay: (slow: boolean) => void;
}) {
  const initial = clip.character.name.trim().charAt(0).toUpperCase();
  return (
    <div className="mt-5 rounded-[20px] bg-surface p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <div
          aria-hidden="true"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-raised text-lg font-semibold text-accent"
        >
          {initial}
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-ink">
            {clip.character.name}
            {clip.character.nameReading && (
              <span className="ml-2 font-jp text-[13px] font-normal text-faint">{clip.character.nameReading}</span>
            )}
          </p>
          <p className="text-[13px] text-faint">
            {ARCHETYPES[clip.character.archetype].title} · {clip.source === "anime" ? "Anime" : "Drama"} · {clip.level}
            {clip.character.vibeEn ? ` · ${clip.character.vibeEn}` : ""}
          </p>
          <p className="mt-3 text-[15px] text-muted">{clip.sceneEn}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onPlay(false)} className={PRIMARY} aria-label={speaking ? "Stop" : "Play the line"}>
          {speaking ? <Square className="h-4 w-4" strokeWidth={1.75} /> : <Play className="h-4 w-4" strokeWidth={1.75} />}
          {speaking ? "Stop" : plays ? "Play again" : "Play"}
        </button>
        <button type="button" onClick={() => onPlay(true)} className={SECONDARY} disabled={speaking}>
          <Snail className="h-4 w-4" strokeWidth={1.75} />
          Slower
        </button>
        <span className="ml-1 text-[12px] tabular-nums text-faint">
          {plays === 0 ? "Not played yet" : `Played ${plays}×`}
        </span>
      </div>
    </div>
  );
}

function ResultPanel({
  clip,
  answer,
  result,
  showFurigana,
  onToggleFurigana,
  onPlay,
  onNext,
}: {
  clip: ListeningClip;
  answer: string;
  result: ListeningResult;
  showFurigana: boolean;
  onToggleFurigana: () => void;
  onPlay: () => void;
  onNext: () => void;
}) {
  const label = scoreLabel(result.score);
  return (
    <div className="mt-4 grid gap-4">
      <div className="rounded-[20px] bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-faint">Accuracy</p>
            <p className="mt-1 flex items-baseline gap-3">
              <span className="text-5xl font-semibold tabular-nums tracking-[-0.03em] text-accent">{result.score}</span>
              <span className="font-jp text-xl text-ink">{label.jp}</span>
              <span className="text-[14px] text-muted">{label.en}</span>
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onPlay} className={SECONDARY}>
              <Play className="h-4 w-4" strokeWidth={1.75} />
              Hear it again
            </button>
            <button type="button" onClick={onNext} className={PRIMARY}>
              Next clip
            </button>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true">
          <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${result.score}%` }} />
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[13px] font-medium text-faint">The line</p>
            <p className="mt-1 text-[22px] text-ink">
              <FuriganaText segments={clip.segments} fallbackText={clip.plain} showFurigana={showFurigana} />
            </p>
            <p className="mt-1 text-[13px] text-faint">{clip.romaji}</p>
            <p className="mt-2 text-[14px] text-muted">{clip.english}</p>
            <button
              type="button"
              aria-pressed={showFurigana}
              onClick={onToggleFurigana}
              className="mt-2 font-jp text-[12px] text-faint underline-offset-4 hover:text-ink hover:underline"
            >
              ふりがな {showFurigana ? "off" : "on"}
            </button>
          </div>
          <div>
            <p className="text-[13px] font-medium text-faint">Sound by sound</p>
            <p className="mt-1 font-jp text-[20px] leading-[1.9]" aria-label="Your answer compared with the line">
              {result.diff.map((d, i) =>
                d.op === "ok" ? (
                  <span key={i} className="text-ink">{d.expected}</span>
                ) : d.op === "miss" ? (
                  <span key={i} className="rounded bg-raised px-0.5 text-faint underline decoration-negative decoration-2 underline-offset-[6px]" title="Missed">
                    {d.expected}
                  </span>
                ) : d.op === "extra" ? (
                  <s key={i} className="text-negative/80" title="Not in the line">{d.got}</s>
                ) : (
                  <span key={i} className="rounded bg-negative-bg px-0.5 text-negative" title={`You wrote ${d.got}`}>
                    {d.expected}
                  </span>
                )
              )}
            </p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-faint">
              <span><span className="text-ink">あ</span> heard</span>
              <span><span className="text-negative">あ</span> misheard</span>
              <span><span className="underline decoration-negative decoration-2 underline-offset-4">あ</span> missed</span>
              <span><s className="text-negative/80">あ</s> extra</span>
            </p>
            {answer.trim() && (
              <p className="mt-3 text-[13px] text-faint">
                You wrote: <span className="font-jp text-muted">{answer.trim()}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {result.mistakes.length > 0 && (
        <div className="rounded-[20px] bg-surface p-5 sm:p-6">
          <h2 className="text-[15px] font-semibold text-ink">What to fix</h2>
          <ul className="mt-3 grid gap-3">
            {result.mistakes.map((m, i) => (
              <li key={i} className="rounded-2xl bg-raised p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-ground px-2.5 py-0.5 text-[12px] font-medium text-muted">
                    {MISTAKE_LABEL[m.kind]}
                  </span>
                  {m.youWrote ? (
                    <s className="font-jp text-[16px] text-negative/90">{m.youWrote}</s>
                  ) : (
                    <span className="text-[13px] text-faint">(missed)</span>
                  )}
                  <span className="text-faint" aria-hidden="true">→</span>
                  <span className="font-jp text-[18px] text-ink">{m.correct}</span>
                  {m.reading && m.reading !== m.correct && (
                    <span className="font-jp text-[14px] text-accent">{m.reading}</span>
                  )}
                  <span className="text-[13px] text-faint">{m.romaji}</span>
                </div>
                {m.verb && (
                  <p className="mt-2 text-[13px] text-muted">
                    <span className="font-jp text-ink">{m.verb.dictionary}</span>
                    <span className="mx-1.5 text-faint">→</span>
                    <span className="font-jp text-ink">{m.verb.form}</span>
                    {m.verb.formNameEn && <span className="ml-2 text-faint">{m.verb.formNameEn}</span>}
                  </p>
                )}
                <p className="mt-2 text-[14px] text-muted">{m.explanationEn}</p>
              </li>
            ))}
          </ul>
          {result.tipEn && <p className="mt-4 text-[14px] text-muted"><span className="text-ink">Tip:</span> {result.tipEn}</p>}
        </div>
      )}
    </div>
  );
}

function StatsPanel({ stats, average, onReset }: { stats: ListeningStats; average: number; onReset: () => void }) {
  const cells: Array<[string, string | number]> = [
    ["Clips", stats.clips],
    ["Average", stats.clips ? `${average}%` : "–"],
    ["Best", stats.clips ? `${stats.bestScore}%` : "–"],
    ["Streak", stats.streak],
  ];
  return (
    <aside className="rounded-[20px] bg-surface p-5 lg:sticky lg:top-20" aria-label="Your listening score">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-ink">Your score</h2>
        {stats.clips > 0 && (
          <button type="button" onClick={onReset} className="text-[12px] text-faint hover:text-ink">
            Reset
          </button>
        )}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {cells.map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-raised p-3">
            <dt className="text-[12px] text-faint">{k}</dt>
            <dd className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[12px] text-faint">
        The streak counts clips in a row at 80% or more. Best streak: {stats.bestStreak}.
      </p>
    </aside>
  );
}

function EmptyState({ onStart }: { onStart: () => void }) {
  return (
    <div className="mt-5 rounded-[20px] bg-surface p-5 sm:p-8">
      <p className="font-jp text-[22px] leading-[2] text-muted">
        <ruby>
          耳<rt>みみ</rt>
        </ruby>
        で
        <ruby>
          聞<rt>き</rt>
        </ruby>
        いて、
        <ruby>
          書<rt>か</rt>
        </ruby>
        いてみよう。
      </p>
      <ol className="mt-5 grid gap-3 sm:grid-cols-3">
        {[
          ["Listen", "A made-up anime or drama character says one line. Replay it, or slow it down."],
          ["Write", "Type what you heard, in hiragana, katakana or kanji."],
          ["Learn", "See your accuracy and what you misheard: the sound, the verb form or the grammar."],
        ].map(([t, d], i) => (
          <li key={t} className="rounded-2xl bg-raised p-4">
            <p className="text-[13px] tabular-nums text-faint">0{i + 1}</p>
            <p className="mt-1 text-[15px] font-medium text-ink">{t}</p>
            <p className="mt-1 text-[13px] text-muted">{d}</p>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onStart} className={`${PRIMARY} mt-5`}>
        <Ear className="h-4 w-4" strokeWidth={1.75} />
        Start listening
      </button>
    </div>
  );
}

function ClipSkeleton() {
  return (
    <div className="mt-5 animate-pulse rounded-[20px] bg-surface p-5 sm:p-6" aria-busy="true" aria-label="Writing a scene">
      <div className="flex gap-4">
        <div className="h-12 w-12 rounded-full bg-raised" />
        <div className="flex-1">
          <div className="h-4 w-32 rounded bg-raised" />
          <div className="mt-2 h-3 w-48 rounded bg-raised" />
          <div className="mt-4 h-4 w-3/4 rounded bg-raised" />
        </div>
      </div>
      <div className="mt-5 h-11 w-28 rounded-full bg-raised" />
    </div>
  );
}
