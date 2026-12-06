"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ListChecks,
  Loader2,
  Mic,
  PenLine,
  RefreshCw,
  Square,
  Volume2,
} from "lucide-react";
import { ChottoMark } from "@/components/ChottoMark";
import { AppNav } from "@/components/AppNav";
import { useReadAloud } from "@/hooks/useReadAloud";
import { useVoiceOutput } from "@/hooks/useVoiceOutput";
import {
  CUSTOM_TOPIC_MAX,
  READING_GENRES,
  hasKanji,
  paceFeedback,
  rubyParts,
  passagePlain,
  scorePronunciation,
  stripForCompare,
  transcriptToKana,
  type EssayGrade,
  type PronunciationResult,
  type ReadingGenre,
  type ReadingPassage,
  type ScoredWord,
} from "@/lib/reading";
import { samplePassage } from "@/lib/readingSamples";
import type { JlptLevel } from "@/lib/types";

/* Reading practice (読解練習). Same system as the talk screen: ground #111, panels #1c1c1c, nested #2a2a2a,
   no borders on panels, the selected pill brighter, the primary an inverted white pill, bronze only on data
   (furigana, the level bars, the score meter). */

const COLUMN = "mx-auto w-full max-w-[1168px] px-4 sm:px-6";
const LEVELS: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];
const TRACK = "grid gap-1 rounded-full bg-surface p-1";
const SEG = "h-11 rounded-full text-[13px] font-medium transition-colors sm:h-9";
const SEG_ON = "bg-raised text-ink";
const SEG_OFF = "text-faint hover:text-ink";
const PRIMARY =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-ground transition-[background-color,transform] hover:bg-white active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-control px-4 text-sm font-medium text-ink transition-[background-color,transform] hover:bg-surface active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 sm:h-9";
const toggleClass = (on: boolean) =>
  `inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors sm:h-8 ${
    on ? "bg-raised text-ink" : "text-faint hover:text-ink"
  }`;

const KIND_LABEL = { "main-idea": "Main idea", detail: "Detail", nuance: "Nuance" } as const;
const GENRE_TITLE = Object.fromEntries(READING_GENRES.map((g) => [g.id, g.title])) as Record<ReadingGenre, string>;
const topicLabel = (p: ReadingPassage) =>
  p.genre === "custom" ? p.customTopic || "Your topic" : GENRE_TITLE[p.genre];

type Stage = "read" | "quiz";

export function ReadingPractice() {
  const [level, setLevel] = useState<JlptLevel>("N4");
  const [genre, setGenre] = useState<ReadingGenre | "custom">("daily-life");
  const [customTopic, setCustomTopic] = useState("");
  const [recentTopics, setRecentTopics] = useState<string[]>([]);
  const customRef = useRef<HTMLInputElement | null>(null);
  const useCustom = genre === "custom";
  const customReady = customTopic.trim().length > 0;
  const [passage, setPassage] = useState<ReadingPassage | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("read");
  const [showFurigana, setShowFurigana] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const [pron, setPron] = useState<PronunciationResult | null>(null);
  const [scoring, setScoring] = useState(false);
  const [heardNothing, setHeardNothing] = useState(false);
  const [picked, setPicked] = useState<ScoredWord | null>(null);

  const readAloud = useReadAloud();
  const voice = useVoiceOutput({ engine: "auto", preset: "senpai", speed: 0.9 });
  const readingRef = useRef<HTMLDivElement | null>(null);

  // Remember the learner's level and topic between visits
  useEffect(() => {
    try {
      const l = localStorage.getItem("chottobot.read.level") as JlptLevel | null;
      const g = localStorage.getItem("chottobot.read.genre") as ReadingGenre | "custom" | null;
      if (l && LEVELS.includes(l)) setLevel(l);
      if (g && (g === "custom" || READING_GENRES.some((x) => x.id === g))) setGenre(g);
      setCustomTopic(localStorage.getItem("chottobot.read.custom") ?? "");
      const recent = JSON.parse(localStorage.getItem("chottobot.read.recentTopics") ?? "[]");
      if (Array.isArray(recent)) setRecentTopics(recent.filter((t) => typeof t === "string").slice(0, 5));
    } catch {
      /* storage blocked */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("chottobot.read.level", level);
      localStorage.setItem("chottobot.read.genre", genre);
      localStorage.setItem("chottobot.read.custom", customTopic);
      localStorage.setItem("chottobot.read.recentTopics", JSON.stringify(recentTopics));
    } catch {
      /* storage blocked */
    }
  }, [level, genre, customTopic, recentTopics]);

  const resetForPassage = useCallback(
    (p: ReadingPassage) => {
      voice.stop();
      readAloud.cancel();
      setPassage(p);
      setStage("read");
      setPron(null);
      setPicked(null);
      setHeardNothing(false);
      requestAnimationFrame(() => readingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    },
    [voice, readAloud]
  );

  const generate = useCallback(async () => {
    const topic = useCustom ? customTopic.trim().slice(0, CUSTOM_TOPIC_MAX) : "";
    if (useCustom && !topic) {
      customRef.current?.focus();
      return;
    }
    if (topic) setRecentTopics((prev) => [topic, ...prev.filter((t) => t !== topic)].slice(0, 5));
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "passage",
          level,
          genre: useCustom ? "random" : genre,
          customTopic: topic || undefined,
          avoidTitle: passage?.title,
        }),
      });
      const data = (await res.json()) as { passage?: ReadingPassage; notice?: string };
      if (!data.passage) throw new Error("No passage");
      if (data.notice === "demo") setNotice("Demo mode: a ready-made passage. Add a Gemini key for new ones each time.");
      else if (data.notice === "demo-custom")
        setNotice("Demo mode: your own topics need a Gemini key, so this is a ready-made passage.");
      else if (data.notice === "fallback")
        setNotice(
          topic
            ? `Gemini is busy, so this is a ready-made passage, not one about “${topic}”. Try again in a moment.`
            : "Gemini is busy, so this is a ready-made passage. Try again in a moment for a new one."
        );
      resetForPassage(data.passage);
    } catch {
      setNotice("Couldn't reach ChottoBot, so this is a ready-made passage.");
      resetForPassage(samplePassage(level));
    } finally {
      setLoading(false);
    }
  }, [level, genre, useCustom, customTopic, passage?.title, resetForPassage]);

  /* ---------- read aloud ---------- */

  const startReading = useCallback(async () => {
    voice.stop();
    setPron(null);
    setPicked(null);
    setHeardNothing(false);
    await readAloud.start();
  }, [voice, readAloud]);

  const finishReading = useCallback(async () => {
    if (!passage) return;
    const take = await readAloud.stop();
    if (!take.transcript.trim()) {
      setHeardNothing(true);
      return;
    }
    setScoring(true);
    try {
      let kana = transcriptToKana(take.transcript, passage);
      // Kanji the passage doesn't contain: ask the server for their reading
      if (hasKanji(kana)) {
        try {
          const res = await fetch("/api/reading", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "kana", text: take.transcript }),
          });
          const data = (await res.json()) as { kana: string | null };
          if (data.kana) kana = stripForCompare(data.kana);
        } catch {
          /* score with what we have */
        }
      }
      setPron(scorePronunciation(passage, kana, take.durationMs, take.longPauses));
    } finally {
      setScoring(false);
    }
  }, [passage, readAloud]);

  const listen = useCallback(() => {
    if (!passage) return;
    if (voice.isSpeaking) {
      voice.stop();
      return;
    }
    readAloud.cancel();
    void voice.speakSingle(passagePlain(passage), "ja");
  }, [passage, voice, readAloud]);

  const listening = readAloud.state === "listening" || readAloud.state === "starting";

  return (
    <div className="flex min-h-dvh flex-col bg-ground text-ink">
      {/* Top bar, same as the talk screen */}
      <header className="sticky top-0 z-20 shrink-0 bg-ground">
        <div className={`${COLUMN} flex h-14 items-center justify-between gap-3`}>
          <div className="flex min-w-0 items-center gap-3">
            <a href="/" className="flex items-center gap-2.5" aria-label="ChottoBot home">
              <ChottoMark />
              <span className="hidden text-[15px] font-semibold tracking-[-0.01em] text-ink sm:inline">ChottoBot</span>
            </a>
            <AppNav current="read" />
          </div>
          {passage && (
            <div className="flex items-center gap-1 rounded-full bg-surface p-1">
              <button
                type="button"
                aria-pressed={showFurigana}
                onClick={() => setShowFurigana((v) => !v)}
                className={`${toggleClass(showFurigana)} font-jp`}
                title="Show readings above kanji"
              >
                ふりがな
              </button>
              <button
                type="button"
                aria-pressed={showTranslation}
                onClick={() => setShowTranslation((v) => !v)}
                className={toggleClass(showTranslation)}
                title="Show an English hint under each paragraph"
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">Translation</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className={`${COLUMN} flex-1 pb-16 pt-5`}>
        <div className="mb-4">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            Reading practice <span className="ml-1 font-jp text-lg font-medium text-faint">読解練習</span>
          </h1>
          <p className="mt-1 text-sm text-muted">
            Read a passage at your level out loud for a pronunciation score, then answer questions on it.
          </p>
        </div>

        {/* Level and topic */}
        <section aria-label="Passage settings" className="rounded-[20px] bg-surface p-4 sm:p-5">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)_auto] lg:items-end">
            <div>
              <h2 className="mb-2 px-1 text-[13px] font-normal text-faint">JLPT level</h2>
              <div className={`${TRACK} grid-cols-5 bg-ground`} role="group" aria-label="JLPT level">
                {LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    aria-pressed={level === lvl}
                    onClick={() => setLevel(lvl)}
                    className={`${SEG} tabular-nums ${level === lvl ? SEG_ON : SEG_OFF}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="mb-2 px-1 text-[13px] font-normal text-faint">Topic</h2>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Topic">
                {READING_GENRES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={genre === g.id}
                    onClick={() => setGenre(g.id)}
                    className={`inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors sm:h-9 ${
                      genre === g.id ? "bg-raised text-ink" : "bg-ground text-muted hover:text-ink"
                    }`}
                  >
                    {g.title}
                    <span className="hidden font-jp text-xs font-normal text-faint xl:inline">{g.jp}</span>
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={useCustom}
                  aria-controls="reading-custom-topic"
                  onClick={() => {
                    setGenre("custom");
                    requestAnimationFrame(() => customRef.current?.focus());
                  }}
                  className={`inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors sm:h-9 ${
                    useCustom ? "bg-raised text-ink" : "bg-ground text-muted hover:text-ink"
                  }`}
                >
                  <PenLine className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Your own
                  <span className="hidden font-jp text-xs font-normal text-faint xl:inline">自由テーマ</span>
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={generate}
              disabled={loading || (useCustom && !customReady)}
              className={`${PRIMARY} w-full lg:w-auto`}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              )}
              {loading ? "Writing a passage" : passage ? "New passage" : "Generate passage"}
            </button>
          </div>

          {useCustom && (
            <div className="mt-4">
              <label htmlFor="reading-custom-topic" className="mb-2 block px-1 text-[13px] text-faint">
                Your topic, in English or Japanese
              </label>
              <div className="relative">
                <input
                  id="reading-custom-topic"
                  ref={customRef}
                  type="text"
                  value={customTopic}
                  maxLength={CUSTOM_TOPIC_MAX}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !loading) {
                      e.preventDefault();
                      void generate();
                    }
                  }}
                  placeholder="My first concert, a trip to Kyoto, 部活の合宿"
                  className="h-11 w-full rounded-full bg-ground pl-4 pr-16 text-sm text-ink placeholder:text-faint focus:outline-none focus-visible:outline-2 focus-visible:outline-ink"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[12px] tabular-nums text-faint">
                  {customTopic.length}/{CUSTOM_TOPIC_MAX}
                </span>
              </div>
              {recentTopics.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="px-1 text-[13px] text-faint">Recent</span>
                  {recentTopics.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCustomTopic(t)}
                      className={`inline-flex h-9 max-w-[16rem] items-center rounded-full px-3 text-[13px] transition-colors sm:h-8 ${
                        customTopic.trim() === t ? "bg-raised text-ink" : "bg-ground text-muted hover:text-ink"
                      }`}
                    >
                      <span className="truncate">{t}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {notice && (
          <p className="mt-3 rounded-2xl bg-warn-bg px-4 py-2.5 text-[13px] text-warn" role="status">
            {notice}
          </p>
        )}

        <div ref={readingRef} className="scroll-mt-20">
          {loading ? (
            <PassageSkeleton />
          ) : !passage ? (
            <EmptyState level={level} onSample={() => resetForPassage(samplePassage(level))} />
          ) : stage === "read" ? (
            <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start">
              <PassageArticle
                passage={passage}
                showFurigana={showFurigana}
                showTranslation={showTranslation}
                scored={pron}
                onPick={setPicked}
                picked={picked}
                actions={
                  <>
                    <button type="button" onClick={listen} className={SECONDARY}>
                      {voice.isSpeaking ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Volume2 className="h-4 w-4" strokeWidth={1.5} />
                      )}
                      {voice.isSpeaking ? "Stop" : "Listen first"}
                    </button>
                  </>
                }
              />

              <ReadAloudPanel
                listening={listening}
                state={readAloud.state}
                errorMsg={readAloud.errorMsg}
                levels={readAloud.levels}
                liveText={readAloud.finalText + readAloud.interim}
                scoring={scoring}
                heardNothing={heardNothing}
                result={pron}
                picked={picked}
                onPick={setPicked}
                onStart={startReading}
                onStop={finishReading}
                footer={
                  <button
                    type="button"
                    onClick={() => {
                      voice.stop();
                      readAloud.cancel();
                      setStage("quiz");
                      requestAnimationFrame(() => readingRef.current?.scrollIntoView({ block: "start" }));
                    }}
                    disabled={listening || scoring}
                    className={`${PRIMARY} w-full`}
                  >
                    <ListChecks className="h-4 w-4" strokeWidth={1.5} />
                    Start comprehension quiz
                  </button>
                }
              />
            </div>
          ) : (
            <QuizStage
              passage={passage}
              showFurigana={showFurigana}
              showTranslation={showTranslation}
              pronScore={pron?.score ?? null}
              onBack={() => setStage("read")}
              onNew={generate}
            />
          )}
        </div>
      </main>
    </div>
  );
}

/* ---------- empty and loading ---------- */

function EmptyState({ level, onSample }: { level: JlptLevel; onSample: () => void }) {
  const steps = [
    { n: "1", t: "Read", d: "A short passage at your level, with furigana you can hide." },
    { n: "2", t: "Read it aloud", d: "ChottoBot listens and marks each word you said clearly, nearly or missed." },
    { n: "3", t: "Answer", d: "Three choice questions, then a short answer in Japanese that ChottoBot marks." },
  ];
  return (
    <div className="mt-5 rounded-[20px] bg-surface p-5 sm:p-8">
      <p className="font-jp text-[22px] leading-[2] text-muted">
        <ruby>
          文章<rt>ぶんしょう</rt>
        </ruby>
        を
        <ruby>
          読<rt>よ</rt>
        </ruby>
        んで、
        <ruby>
          声<rt>こえ</rt>
        </ruby>
        に
        <ruby>
          出<rt>だ</rt>
        </ruby>
        してみよう。
      </p>
      <ol className="mt-5 grid gap-3 sm:grid-cols-3">
        {steps.map((s) => (
          <li key={s.n} className="rounded-2xl bg-raised p-4">
            <span className="text-[13px] font-medium tabular-nums text-accent">{s.n}</span>
            <h3 className="mt-1 text-[15px] font-medium text-ink">{s.t}</h3>
            <p className="mt-1 text-sm text-muted">{s.d}</p>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-sm text-muted">
        Pick a level and topic above and generate a passage, or{" "}
        <button type="button" onClick={onSample} className="font-medium text-ink underline decoration-control underline-offset-4 hover:decoration-ink">
          open a sample {level} passage
        </button>
        .
      </p>
    </div>
  );
}

function PassageSkeleton() {
  const lines = [92, 100, 84, 0, 96, 88, 100, 70, 0, 94, 60];
  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]" aria-busy="true" aria-label="Writing a passage">
      <div className="rounded-[20px] bg-surface p-5 sm:p-8">
        <div className="h-7 w-48 animate-pulse rounded-full bg-raised" />
        <div className="mt-2 h-4 w-32 animate-pulse rounded-full bg-raised/70" />
        <div className="mt-8 space-y-5">
          {lines.map((w, i) =>
            w === 0 ? (
              <div key={i} className="h-2" />
            ) : (
              <div key={i} className="h-5 animate-pulse rounded-full bg-raised" style={{ width: `${w}%`, animationDelay: `${i * 60}ms` }} />
            )
          )}
        </div>
      </div>
      <div className="h-72 animate-pulse rounded-[20px] bg-surface" />
    </div>
  );
}

/* ---------- the passage ---------- */

function wordClass(status: ScoredWord["status"] | undefined) {
  if (status === "missed") return "rounded-md bg-negative-bg text-negative";
  if (status === "close") return "underline decoration-warn decoration-2 underline-offset-[6px]";
  return "";
}

function PassageText({
  passage,
  showFurigana,
  showTranslation,
  scored,
  picked,
  onPick,
  size = "lg",
}: {
  passage: ReadingPassage;
  showFurigana: boolean;
  showTranslation: boolean;
  scored?: PronunciationResult | null;
  picked?: ScoredWord | null;
  onPick?: (w: ScoredWord) => void;
  size?: "lg" | "sm";
}) {
  const text = size === "lg" ? "text-[19px] sm:text-[21px] leading-[2.3]" : "text-[17px] leading-[2.15]";
  return (
    <div className="space-y-6" lang="ja">
      {passage.paragraphs.map((para, p) => {
        let w = 0;
        return (
          <div key={p}>
            <p className={`font-jp text-ink ${text}`}>
              {para.map((sent, si) => (
                <span key={si}>
                  {sent.segments.map((seg, gi) => {
                    const word = scored?.words[p]?.[w++];
                    const ruby =
                      showFurigana && seg.reading
                        ? rubyParts(seg.text, seg.reading).map((part, pi) =>
                            part.reading ? (
                              <ruby key={pi}>
                                {part.text}
                                <rp>(</rp>
                                <rt>{part.reading}</rt>
                                <rp>)</rp>
                              </ruby>
                            ) : (
                              <span key={pi}>{part.text}</span>
                            )
                          )
                        : seg.text;
                    if (word && (word.status === "missed" || word.status === "close") && onPick) {
                      return (
                        <button
                          key={gi}
                          type="button"
                          onClick={() => onPick(word)}
                          title={`${word.reading} · ${word.romaji}`}
                          aria-label={`${seg.text}: ${word.status === "missed" ? "missed" : "nearly"}, reading ${word.reading}`}
                          className={`${wordClass(word.status)} cursor-pointer px-0.5 ${picked === word ? "outline outline-2 outline-offset-2 outline-ink" : ""}`}
                        >
                          {ruby}
                        </button>
                      );
                    }
                    return <span key={gi}>{ruby}</span>;
                  })}
                </span>
              ))}
            </p>
            {showTranslation && (
              <p className="mt-2 border-l-2 border-raised pl-3 text-sm leading-relaxed text-muted" lang="en">
                {para.map((s) => s.english).join(" ")}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PassageArticle({
  passage,
  showFurigana,
  showTranslation,
  scored,
  picked,
  onPick,
  actions,
}: {
  passage: ReadingPassage;
  showFurigana: boolean;
  showTranslation: boolean;
  scored: PronunciationResult | null;
  picked: ScoredWord | null;
  onPick: (w: ScoredWord) => void;
  actions: React.ReactNode;
}) {
  return (
    <article className="rounded-[20px] bg-surface p-5 sm:p-8" aria-labelledby="passage-title">
      <header className="mb-6">
        <p className="text-[13px] text-faint">
          {passage.level} · {topicLabel(passage)}
        </p>
        <h2 id="passage-title" className="mt-1 font-jp text-2xl font-semibold tracking-[-0.01em] text-ink" lang="ja">
          {passage.title}
        </h2>
        {showTranslation && <p className="mt-1 text-sm text-muted">{passage.titleEn}</p>}
      </header>
      <PassageText
        passage={passage}
        showFurigana={showFurigana}
        showTranslation={showTranslation}
        scored={scored}
        picked={picked}
        onPick={onPick}
      />
      {scored && (
        <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-faint">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-5 rounded bg-negative-bg" /> Missed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 bg-warn" /> Nearly
          </span>
          <span>Tap a marked word for its reading.</span>
        </p>
      )}
      <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{actions}</div>
    </article>
  );
}

/* ---------- read-aloud panel and scorecard ---------- */

function ReadAloudPanel({
  listening,
  state,
  errorMsg,
  levels,
  liveText,
  scoring,
  heardNothing,
  result,
  picked,
  onPick,
  onStart,
  onStop,
  footer,
}: {
  listening: boolean;
  state: ReturnType<typeof useReadAloud>["state"];
  errorMsg: string | null;
  levels: number[];
  liveText: string;
  scoring: boolean;
  heardNothing: boolean;
  result: PronunciationResult | null;
  picked: ScoredWord | null;
  onPick: (w: ScoredWord) => void;
  onStart: () => void;
  onStop: () => void;
  footer: React.ReactNode;
}) {
  const unsupported = state === "unsupported";
  return (
    <aside aria-label="Read aloud" className="rounded-[20px] bg-surface p-5 lg:sticky lg:top-20">
      <h2 className="text-[15px] font-medium text-ink">Read aloud to score pronunciation</h2>
      <p className="mt-1 text-sm text-muted">
        {listening
          ? "Listening. Read the whole passage, then press stop."
          : "Press the mic and read the passage from the start at your own pace."}
      </p>

      <div className="mt-5 flex items-center gap-4">
        <button
          type="button"
          onClick={listening ? onStop : onStart}
          disabled={unsupported || scoring}
          aria-pressed={listening}
          aria-label={listening ? "Stop and score" : "Start reading aloud"}
          className={`relative inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
            listening ? "bg-negative text-ground" : "bg-ink text-ground hover:bg-white"
          }`}
        >
          {listening && <span className="absolute inset-0 animate-ping rounded-full bg-negative/40" aria-hidden="true" />}
          {listening ? <Square className="relative h-5 w-5 fill-current" /> : <Mic className="h-6 w-6" strokeWidth={1.5} />}
        </button>
        {/* Live mic level */}
        <div className="flex h-12 flex-1 items-center gap-[3px]" aria-hidden="true">
          {levels.map((v, i) => (
            <span
              key={i}
              className={`w-full rounded-full transition-[height] duration-75 ${listening ? "bg-accent" : "bg-raised"}`}
              style={{ height: `${Math.max(8, v * 100)}%` }}
            />
          ))}
        </div>
      </div>

      {(listening || liveText) && !result && (
        <p className="mt-4 min-h-12 rounded-2xl bg-raised px-4 py-3 font-jp text-[15px] leading-relaxed text-ink" lang="ja" aria-live="polite">
          {liveText || <span className="text-faint">…</span>}
        </p>
      )}

      {scoring && (
        <p className="mt-4 inline-flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> Scoring your reading
        </p>
      )}
      {heardNothing && !listening && (
        <p className="mt-4 text-sm text-muted">ChottoBot didn&rsquo;t hear any Japanese. Check the mic and try again.</p>
      )}
      {(unsupported || errorMsg) && (
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-negative-bg px-3 py-2 text-[13px] text-negative">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          {unsupported ? "This browser has no speech recognition. Open ChottoBot in Chrome or Edge to be scored." : errorMsg}
        </p>
      )}

      {result && <Scorecard result={result} picked={picked} onPick={onPick} />}

      <div className="mt-5 border-t border-line pt-5">
        <p className="mb-3 text-sm text-muted">
          {result ? "Done reading? Check what you understood." : "You can skip the reading score and go straight to the questions."}
        </p>
        {footer}
      </div>
    </aside>
  );
}

function Scorecard({
  result,
  picked,
  onPick,
}: {
  result: PronunciationResult;
  picked: ScoredWord | null;
  onPick: (w: ScoredWord) => void;
}) {
  const all = result.words.flat().filter((w) => w.status !== "skip");
  const counts = {
    correct: all.filter((w) => w.status === "correct").length,
    close: all.filter((w) => w.status === "close").length,
    missed: all.filter((w) => w.status === "missed").length,
  };
  // Words read to the end: an unbroken run of missed words at the end means the learner stopped early
  let tail = 0;
  for (let i = all.length - 1; i >= 0 && all[i].status === "missed"; i--) tail++;
  const stoppedEarly = tail >= 4;
  const readWords = stoppedEarly ? all.slice(0, all.length - tail) : all;
  // Particles and endings on their own are noise in a practice list: keep words with kanji, katakana or 3+ kana
  const toWork = readWords.filter(
    (w) => w.status !== "correct" && (hasKanji(w.text) || /[゠-ヿ]/.test(w.text) || w.text.length >= 3)
  );
  const verdict =
    result.score >= 90 ? "Clear and accurate." : result.score >= 70 ? "Good. A few words to tidy." : result.score >= 40 ? "Getting there." : "Try it again, a little slower.";

  return (
    <div className="mt-5 border-t border-line pt-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-faint">Pronunciation</p>
          <p className="text-5xl font-semibold tabular-nums tracking-[-0.03em] text-ink">
            {result.score}
            <span className="text-2xl text-faint">%</span>
          </p>
        </div>
        <p className="pb-1 text-right text-sm text-muted">{verdict}</p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={result.score} aria-label="Pronunciation score">
        <div className="h-full rounded-full bg-accent" style={{ width: `${result.score}%` }} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ["Clear", counts.correct, "text-ink"],
          ["Nearly", counts.close, "text-warn"],
          ["Missed", counts.missed, "text-negative"],
        ].map(([label, n, tone]) => (
          <div key={label as string} className="flex flex-col-reverse rounded-2xl bg-raised px-2 py-2.5">
            <dt className="text-[13px] text-faint">{label as string}</dt>
            <dd className={`text-lg font-semibold tabular-nums ${tone}`}>{n as number}</dd>
          </div>
        ))}
      </dl>

      {stoppedEarly && (
        <p className="mt-4 text-sm text-muted">
          <span className="font-medium text-ink">Not finished. </span>
          The last {tail} words weren&rsquo;t heard. Read to the end for a full score.
        </p>
      )}
      <p className="mt-3 text-sm text-muted">
        <span className="font-medium text-ink">Pace. </span>
        {paceFeedback(result)}
      </p>

      {toWork.length > 0 && (
        <div className="mt-4">
          <p className="text-[13px] text-faint">Words to practise</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {toWork.slice(0, 14).map((w, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onPick(w)}
                className={`inline-flex h-9 items-center rounded-full px-3 font-jp text-sm transition-colors ${
                  picked === w ? "bg-ink text-ground" : w.status === "missed" ? "bg-negative-bg text-negative hover:bg-raised" : "bg-raised text-warn hover:bg-control"
                }`}
              >
                {w.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {picked && (
        <div className="mt-3 rounded-2xl bg-raised p-3" aria-live="polite">
          <p className="font-jp text-lg text-ink" lang="ja">
            {picked.text} <span className="text-accent">{picked.reading}</span>
          </p>
          <p className="text-sm text-muted">{picked.romaji}</p>
          <p className="mt-1 text-[13px] text-faint">
            Heard: <span className="font-jp text-muted">{picked.heard || "nothing"}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/* ---------- quiz ---------- */

function QuizStage({
  passage,
  showFurigana,
  showTranslation,
  pronScore,
  onBack,
  onNew,
}: {
  passage: ReadingPassage;
  showFurigana: boolean;
  showTranslation: boolean;
  pronScore: number | null;
  onBack: () => void;
  onNew: () => void;
}) {
  const [choices, setChoices] = useState<Array<number | null>>(() => passage.choiceQuestions.map(() => null));
  const [essays, setEssays] = useState<string[]>(() => passage.essayQuestions.map(() => ""));
  const [checked, setChecked] = useState(false);
  const [grading, setGrading] = useState(false);
  const [grades, setGrades] = useState<EssayGrade[] | null>(null);
  const [gradeNotice, setGradeNotice] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const allChosen = choices.every((c) => c !== null);
  const choiceRight = useMemo(
    () => passage.choiceQuestions.filter((q, i) => choices[i] === q.answerIndex).length,
    [choices, passage.choiceQuestions]
  );
  const essayTotal = grades?.reduce((a, g) => a + g.score, 0) ?? 0;

  const submit = async () => {
    setChecked(true);
    setGrading(true);
    setGradeNotice(null);
    try {
      const res = await fetch("/api/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "grade", passage, answers: essays }),
      });
      const data = (await res.json()) as { grades?: EssayGrade[]; notice?: string };
      setGrades(data.grades ?? null);
      if (data.notice === "fallback") setGradeNotice("Gemini was busy, so the short answers got a rough mark only.");
    } catch {
      setGradeNotice("Couldn't reach ChottoBot to mark the short answers.");
    } finally {
      setGrading(false);
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  };

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      {/* The passage stays to hand: a pinned pane on desktop, a drawer on phones */}
      <aside className="lg:sticky lg:top-20" aria-label="Passage">
        <details className="group rounded-[20px] bg-surface lg:hidden">
          <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 truncate text-[15px] font-medium text-ink">
              Passage <span className="font-jp text-muted">· {passage.title}</span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-faint transition-transform group-open:rotate-180" strokeWidth={1.5} />
          </summary>
          <div className="px-5 pb-5">
            <PassageText passage={passage} showFurigana={showFurigana} showTranslation={showTranslation} size="sm" />
          </div>
        </details>
        <div className="hidden max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[20px] bg-surface p-6 lg:block">
          <p className="text-[13px] text-faint">
            {passage.level} · {topicLabel(passage)}
          </p>
          <h2 className="mb-5 mt-1 font-jp text-xl font-semibold text-ink" lang="ja">
            {passage.title}
          </h2>
          <PassageText passage={passage} showFurigana={showFurigana} showTranslation={showTranslation} size="sm" />
        </div>
      </aside>

      <section aria-label="Comprehension quiz" className="space-y-5">
        <div ref={resultsRef} className="scroll-mt-20">
          {checked && (
            <div className="rounded-[20px] bg-surface p-5">
              <h2 className="text-[15px] font-medium text-ink">Your results</h2>
              <dl className="mt-3 grid grid-cols-3 gap-2">
                <Stat label="Choices" value={`${choiceRight}/${passage.choiceQuestions.length}`} />
                <Stat
                  label="Short answers"
                  value={grading ? "…" : grades ? `${essayTotal}/${passage.essayQuestions.length * 10}` : "–"}
                />
                <Stat label="Pronunciation" value={pronScore === null ? "–" : `${pronScore}%`} />
              </dl>
              {gradeNotice && <p className="mt-3 text-[13px] text-warn">{gradeNotice}</p>}
            </div>
          )}
        </div>

        <div className="rounded-[20px] bg-surface p-5 sm:p-6">
          <h2 className="text-[15px] font-medium text-ink">
            Part A <span className="font-normal text-faint">· Choose the best answer</span>
          </h2>
          <ol className="mt-4 space-y-6">
            {passage.choiceQuestions.map((q, qi) => {
              const chosen = choices[qi];
              return (
                <li key={qi}>
                  <fieldset>
                    <legend className="w-full">
                      <span className="text-[13px] text-faint">
                        {qi + 1} · {KIND_LABEL[q.kind] ?? "Question"}
                      </span>
                      <span className="mt-1 block font-jp text-[17px] leading-relaxed text-ink" lang="ja">
                        {q.question}
                      </span>
                      <span className="mt-0.5 block text-sm text-faint">{q.questionEn}</span>
                    </legend>
                    <div className="mt-3 grid gap-1.5">
                      {q.options.map((opt, oi) => {
                        const isChosen = chosen === oi;
                        const isRight = q.answerIndex === oi;
                        const tone = checked
                          ? isRight
                            ? "bg-raised text-ink ring-1 ring-positive"
                            : isChosen
                              ? "bg-negative-bg text-negative"
                              : "bg-ground text-faint"
                          : isChosen
                            ? "bg-raised text-ink ring-1 ring-ink"
                            : "bg-ground text-muted hover:bg-raised/60 hover:text-ink";
                        return (
                          <label
                            key={oi}
                            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink ${tone} ${checked ? "cursor-default" : ""}`}
                          >
                            <input
                              type="radio"
                              name={`q-${passage.id}-${qi}`}
                              className="sr-only"
                              checked={isChosen}
                              disabled={checked}
                              onChange={() => setChoices((c) => c.map((v, i) => (i === qi ? oi : v)))}
                            />
                            <span className="w-4 shrink-0 text-[13px] tabular-nums text-faint">{"abcd"[oi] ?? oi + 1}</span>
                            <span className="font-jp text-[15px]" lang="ja">
                              {opt}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {checked && (
                      <p className="mt-2 text-sm text-muted">
                        <span className={chosen === q.answerIndex ? "font-medium text-positive" : "font-medium text-negative"}>
                          {chosen === q.answerIndex ? "Right. " : "Not quite. "}
                        </span>
                        {q.explanationEn}
                      </p>
                    )}
                  </fieldset>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="rounded-[20px] bg-surface p-5 sm:p-6">
          <h2 className="text-[15px] font-medium text-ink">
            Part B <span className="font-normal text-faint">· Answer in a sentence or two</span>
          </h2>
          <p className="mt-1 text-sm text-muted">Answer in Japanese if you can. English answers are marked too, for up to 6 of 10.</p>
          <ol className="mt-4 space-y-6">
            {passage.essayQuestions.map((q, qi) => {
              const g = grades?.[qi];
              return (
                <li key={qi}>
                  <label htmlFor={`essay-${qi}`} className="block">
                    <span className="block font-jp text-[17px] leading-relaxed text-ink" lang="ja">
                      {q.prompt}
                    </span>
                    <span className="mt-0.5 block text-sm text-faint">{q.promptEn}</span>
                  </label>
                  <textarea
                    id={`essay-${qi}`}
                    lang="ja"
                    rows={3}
                    value={essays[qi]}
                    disabled={checked}
                    onChange={(e) => setEssays((v) => v.map((x, i) => (i === qi ? e.target.value : x)))}
                    placeholder="日本語で書いてください"
                    className="mt-3 w-full resize-y rounded-2xl bg-ground px-4 py-3 font-jp text-[15px] leading-relaxed text-ink placeholder:text-faint focus:outline-none focus-visible:outline-2 focus-visible:outline-ink disabled:text-muted"
                  />
                  {checked && (
                    <div className="mt-2 space-y-2 rounded-2xl bg-raised p-4 text-sm">
                      {grading ? (
                        <p className="inline-flex items-center gap-2 text-muted">
                          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> ChottoBot is marking this
                        </p>
                      ) : g ? (
                        <>
                          <p className="text-ink">
                            <span className="font-semibold tabular-nums">{g.score}/10</span>{" "}
                            <span className="text-muted">{g.feedbackEn}</span>
                          </p>
                          {g.correctedJapanese && (
                            <p className="text-muted">
                              Natural version: <span className="font-jp text-ink" lang="ja">{g.correctedJapanese}</span>
                            </p>
                          )}
                        </>
                      ) : null}
                      <p className="text-muted">
                        Model answer: <span className="font-jp text-ink" lang="ja">{q.modelAnswer}</span>
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button type="button" onClick={onBack} className={SECONDARY}>
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to reading
          </button>
          {checked ? (
            <button type="button" onClick={onNew} className={PRIMARY}>
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              New passage
            </button>
          ) : (
            <button type="button" onClick={submit} disabled={!allChosen} className={PRIMARY}>
              <ListChecks className="h-4 w-4" strokeWidth={1.5} />
              {allChosen ? "Check my answers" : "Answer every question in Part A"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse rounded-2xl bg-raised px-3 py-3">
      <dt className="text-[13px] text-faint">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums text-ink">{value}</dd>
    </div>
  );
}
