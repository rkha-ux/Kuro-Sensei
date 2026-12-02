"use client";

import Script from "next/script";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { summarise, timeOf, whenLabel, type HistoryFile, type Summary } from "@/lib/history";

type Status = "loading" | "ready" | "empty" | "error";
const LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
const LIST_CAP = 4;

declare global {
  interface Window {
    Charts?: {
      bars: (el: HTMLElement, o: Record<string, unknown>) => unknown;
      barList: (el: HTMLElement, rows: { label: string; value: number }[], o?: Record<string, unknown>) => unknown;
    };
  }
}

/* 漢字[かな] → ruby, so every corrected sentence carries its furigana */
function Furigana({ text }: { text: string }) {
  const parts = text.split(/([々一-鿿]+\[[^\]]+\])/g);
  return (
    <span lang="ja">
      {parts.map((p, i) => {
        const m = p.match(/^([々一-鿿]+)\[([^\]]+)\]$/);
        return m ? (
          <ruby key={i}>
            {m[1]}
            <rt>{m[2]}</rt>
          </ruby>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        );
      })}
    </span>
  );
}

const Icon = {
  today: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="2.5" y="3.5" width="11" height="10" rx="2" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" strokeLinecap="round" />
    </svg>
  ),
  talk: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="5.5" y="1.75" width="5" height="8" rx="2.5" />
      <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.25" strokeLinecap="round" />
    </svg>
  ),
  about: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.25V11M8 5v.01" strokeLinecap="round" />
    </svg>
  ),
  menu: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M2.5 5h11M2.5 11h11" strokeLinecap="round" />
    </svg>
  ),
  close: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
    </svg>
  ),
  search: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="7" cy="7" r="4.25" />
      <path d="M10.25 10.25 13.5 13.5" strokeLinecap="round" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.75V8.5M8 11v.01" strokeLinecap="round" />
    </svg>
  ),
};

function Mark() {
  return (
    <svg className="kh-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 5.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"
      />
    </svg>
  );
}

const EMPTY_FILE: HistoryFile = {
  updated: "",
  today: "2026-12-02",
  goalMinutes: 15,
  suggested: { topic: "Daily Life", subject: "Introducing yourself", register: "Formal" },
  conversations: [],
};

export function KuroHome() {
  const [status, setStatus] = useState<Status>("loading");
  const [file, setFile] = useState<HistoryFile | null>(null);
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("N4");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chartsReady, setChartsReady] = useState(false);
  const chartEl = useRef<HTMLDivElement>(null);
  const kindsEl = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    // ?state=loading|empty|error shows each state for review
    const forced = new URLSearchParams(window.location.search).get("state");
    setStatus("loading");
    if (forced === "loading") return;
    try {
      if (forced === "error") throw new Error("forced");
      const res = await fetch("/data/conversations.json", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as HistoryFile;
      if (forced === "empty") data.conversations = [];
      setFile(data);
      setStatus(data.conversations.length ? "ready" : "empty");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
    try {
      const saved = localStorage.getItem("kuro.level");
      if (saved && (LEVELS as readonly string[]).includes(saved)) setLevel(saved as (typeof LEVELS)[number]);
    } catch {}
    if (window.Charts) setChartsReady(true);
  }, [load]);

  useEffect(() => {
    try {
      localStorage.setItem("kuro.level", level);
    } catch {}
  }, [level]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const s: Summary | null = useMemo(
    () => (status === "ready" || status === "empty" ? summarise(file ?? EMPTY_FILE) : null),
    [file, status],
  );

  useEffect(() => {
    if (!chartsReady || !s || !window.Charts) return;
    if (chartEl.current) {
      chartEl.current.innerHTML = "";
      window.Charts.bars(chartEl.current, {
        labels: s.days.map((d) => d.label),
        values: s.days.map((d) => d.minutes),
        highlight: s.days.length - 1,
        reference: { value: s.goal, label: `Goal ${s.goal} min` },
        format: (v: number) => `${v} min`,
        tickFormat: (v: number) => String(v),
        height: () => Math.max(200, chartEl.current?.clientHeight ?? 236),
        xAt: [0, 4, 8, 13],
      });
    }
    if (kindsEl.current && s.corrections > 0) {
      kindsEl.current.innerHTML = "";
      window.Charts.barList(
        kindsEl.current,
        s.byKind.map((k) => ({ label: k.label, value: k.count })),
        {},
      );
    }
  }, [chartsReady, s]);

  const file0 = file ?? EMPTY_FILE;
  const today = file0.today;
  const dateLine = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const updated = file0.updated ? file0.updated.slice(11, 16) : "08:21";

  const filtered = (s?.conversations ?? []).filter((c) => {
    const q = query.trim().toLowerCase();
    return !q || `${c.subject} ${c.topic}`.toLowerCase().includes(q);
  });
  const shown = showAll || query ? filtered : filtered.slice(0, LIST_CAP);
  const ready = status === "ready";
  const loading = status === "loading";
  const failed = status === "error";
  const firstRun = status === "empty";

  const errorLine = (what: string) => (
    <div className="kh-error" role="status">
      <span className="kh-error-icon">{Icon.alert}</span>
      <span>
        Couldn’t load {what}. Last updated {updated}.
      </span>
      <button type="button" className="kh-text-btn" onClick={load}>
        Retry
      </button>
    </div>
  );

  const nav = (
    <nav aria-label="Main">
      <a className="kh-nav-item" href="/app" aria-current="page">
        {Icon.today}
        Today
      </a>
      <a className="kh-nav-item" href="/app/talk">
        {Icon.talk}
        Talk to Kuro
      </a>
      <p className="kh-group">Help</p>
      <a className="kh-nav-item" href="/">
        {Icon.about}
        About Kuro
      </a>
    </nav>
  );

  return (
    <div className="kh" data-status={status}>
      <Script src="/assets/app/charts.js" strategy="afterInteractive" onReady={() => setChartsReady(true)} />
      <a className="kh-skip" href="#today">
        Skip to today
      </a>

      <aside className="kh-sidebar">
        <a className="kh-brand" href="/app">
          <Mark />
          <span>Kuro</span>
        </a>
        {nav}
      </aside>

      {menuOpen && (
        <div className="kh-sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="kh-sheet-head">
            <a className="kh-brand" href="/app">
              <Mark />
              <span>Kuro</span>
            </a>
            <button type="button" className="kh-icon-btn" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              {Icon.close}
            </button>
          </div>
          {nav}
        </div>
      )}

      <header className="kh-topbar">
        <button
          type="button"
          className="kh-icon-btn kh-menu"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          {Icon.menu}
        </button>
        <a className="kh-brand kh-brand-top" href="/app">
          <Mark />
          <span>Kuro</span>
        </a>
        <p className="kh-crumb">
          <span>Today</span>
          <span className="kh-crumb-date">{dateLine}</span>
        </p>
        <div className="kh-switcher">
          <label htmlFor="kh-level">JLPT level</label>
          <select id="kh-level" value={level} onChange={(e) => setLevel(e.target.value as (typeof LEVELS)[number])}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="kh-canvas" id="today">
        {/* 12 columns, 16px gutter: KPI strip spans 12; then 8 + 4 twice, so both rows share the line after column 8 */}
        <div className="kh-title-row">
          <div>
            <h1>Let’s talk about today</h1>
            <p className="kh-finding">
              {loading && <span className="kh-skel" style={{ width: 280, height: 16 }} />}
              {failed && "Your history didn’t load. You can still start a talk."}
              {firstRun && "Your first talk sets the numbers on this screen."}
              {ready && s?.topKind && (
                <>
                  {s.topKind.label} were {s.topKind.count} of your last {s.corrections} corrections.
                </>
              )}
            </p>
          </div>
          <a className="kh-primary" href="/app/talk">
            Start today’s talk
          </a>
        </div>

        <section className="kh-kpis" aria-label="Your numbers">
          <div className="kh-kpi">
            <p className="kh-kpi-label">Spoken today</p>
            <p className="kh-kpi-value">
              {s ? s.todayMinutes : loading ? <span className="kh-skel kh-skel-kpi" /> : <span className="kh-dash" aria-label="Not available">—</span>}
              {s && <small>/ {s.goal} min</small>}
            </p>
            <p className="kh-kpi-note">
              {s ? (s.toGoal > 0 ? `${s.toGoal} min to your goal` : "Goal reached") : " "}
            </p>
          </div>
          <div className="kh-kpi">
            <p className="kh-kpi-label">Streak</p>
            <p className="kh-kpi-value">
              {s ? s.streak : loading ? <span className="kh-skel kh-skel-kpi" /> : <span className="kh-dash" aria-label="Not available">—</span>}
              {s && <small> {s.streak === 1 ? "day" : "days"}</small>}
            </p>
            <p className="kh-kpi-note">
              {s && s.streak > 0 ? `Since ${s.days[s.days.length - s.streak].label}` : s ? "Talk today to start one" : " "}
            </p>
          </div>
          <div className="kh-kpi">
            <p className="kh-kpi-label">Last 14 days</p>
            <p className="kh-kpi-value">
              {s ? s.windowMinutes : loading ? <span className="kh-skel kh-skel-kpi" /> : <span className="kh-dash" aria-label="Not available">—</span>}
              {s && <small> min</small>}
            </p>
            <p className="kh-kpi-note">{s ? `On ${s.practisedDays} of 14 days` : " "}</p>
          </div>
          <div className="kh-kpi">
            <p className="kh-kpi-label">Corrections</p>
            <p className="kh-kpi-value">{s ? s.corrections : loading ? <span className="kh-skel kh-skel-kpi" /> : <span className="kh-dash" aria-label="Not available">—</span>}</p>
            <p className="kh-kpi-note">
              {s ? `In ${s.conversations.length} ${s.conversations.length === 1 ? "talk" : "talks"}` : " "}
            </p>
          </div>
        </section>

        <div className="kh-grid">
          <section className="kh-panel kh-span-8 kh-talk" aria-labelledby="kh-talk-h">
            <header className="kh-panel-head">
              <h2 id="kh-talk-h">Today’s talk</h2>
              <span className="kh-meta">
                {level} · {file0.suggested.register}
              </span>
            </header>
            <div className="kh-topic">
              <p className="kh-topic-kicker">
                {loading ? <span className="kh-skel" style={{ width: 88, height: 14 }} /> : file0.suggested.topic}
              </p>
              <p className="kh-topic-name">
                {loading ? <span className="kh-skel" style={{ width: 240, height: 20 }} /> : file0.suggested.subject}
              </p>
            </div>
            <h3 className="kh-sub">Practise</h3>
            {loading && (
              <ul className="kh-drills">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="kh-drill">
                    <span className="kh-skel" style={{ width: 84, height: 14 }} />
                    <span className="kh-skel" style={{ width: "70%", height: 22 }} />
                  </li>
                ))}
              </ul>
            )}
            {failed && errorLine("your corrections")}
            {firstRun && (
              <p className="kh-empty">Kuro picks what to practise from your corrections after your first talk.</p>
            )}
            {ready && s && (
              <ul className="kh-drills">
                {s.practise.map((p) => (
                  <li key={`${p.from}-${p.kind}`} className="kh-drill">
                    <span className="kh-drill-kind">{s.byKind.find((k) => k.kind === p.kind)?.label}</span>
                    <div className="kh-drill-body">
                      <p className="kh-drill-jp">
                        <Furigana text={p.fixed} />
                      </p>
                      <p className="kh-drill-said">
                        You said <span lang="ja">{p.said}</span>
                      </p>
                    </div>
                    <p className="kh-drill-note">{p.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="kh-panel kh-span-4" aria-labelledby="kh-min-h">
            <header className="kh-panel-head">
              <h2 id="kh-min-h">Minutes spoken</h2>
              <span className="kh-meta">Last 14 days</span>
            </header>
            {failed ? errorLine("your minutes") : loading ? <div className="kh-skel kh-skel-chart" /> : <div className="kh-chart" ref={chartEl} />}
          </section>

          <section className="kh-panel kh-span-8" aria-labelledby="kh-conv-h">
            <header className="kh-panel-head">
              <h2 id="kh-conv-h">
                Conversations {s && s.conversations.length > 0 && <span className="kh-count">{s.conversations.length}</span>}
              </h2>
              <label className="kh-search">
                <span className="kh-search-icon">{Icon.search}</span>
                <span className="kh-vh">Search conversations</span>
                <input
                  type="search"
                  placeholder="Search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  disabled={!ready}
                />
              </label>
            </header>
            <div className="kh-list" role="table" aria-label="Conversations">
              <div className="kh-list-head" role="row">
                <span role="columnheader">Conversation</span>
                <span role="columnheader">When</span>
                <span role="columnheader">Level</span>
                <span role="columnheader" className="n">
                  Minutes
                </span>
                <span role="columnheader" className="n">
                  Fixes
                </span>
              </div>
              {loading &&
                [0, 1, 2, 3].map((i) => (
                  <div key={i} className="kh-list-row" role="row">
                    <span className="kh-skel" style={{ width: "60%", height: 14 }} />
                    <span className="kh-skel" style={{ width: 64, height: 14 }} />
                    <span className="kh-skel" style={{ width: 24, height: 14 }} />
                    <span className="kh-skel n" style={{ width: 20, height: 14 }} />
                    <span className="kh-skel n" style={{ width: 16, height: 14 }} />
                  </div>
                ))}
              {failed && errorLine("your conversations")}
              {firstRun && <p className="kh-empty">No conversations yet. Your talks with Kuro are listed here.</p>}
              {ready && shown.length === 0 && <p className="kh-empty">No conversation matches “{query}”.</p>}
              {ready &&
                shown.map((c) => (
                  <div key={c.id} className="kh-list-row" role="row">
                    <span role="cell" className="kh-cell-id">
                      <span className="kh-cell-main">{c.subject}</span>
                      <span className="kh-cell-sub">{c.topic}</span>
                    </span>
                    <span role="cell" className="kh-cell-when">
                      <span className="kh-cell-main">{whenLabel(c.start, today)}</span>
                      <span className="kh-cell-sub num">{timeOf(c.start)}</span>
                    </span>
                    <span role="cell" className="kh-cell-level">
                      {c.level} · {c.register}
                    </span>
                    <span role="cell" className="n num kh-cell-min">
                      {c.minutes}
                      <small> min</small>
                    </span>
                    <span role="cell" className="n num kh-cell-fix">
                      {c.corrections.length}
                      <span className="kh-fix-word">{c.corrections.length === 1 ? " fix" : " fixes"}</span>
                    </span>
                  </div>
                ))}
            </div>
            {ready && !query && filtered.length > LIST_CAP && (
              <button type="button" className="kh-text-btn kh-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show fewer" : `Show all ${filtered.length}`}
              </button>
            )}
          </section>

          <section className="kh-panel kh-span-4" aria-labelledby="kh-kind-h">
            <header className="kh-panel-head">
              <h2 id="kh-kind-h">Corrections by kind</h2>
              <span className="kh-meta">{s ? `${s.corrections} total` : " "}</span>
            </header>
            {failed && errorLine("your corrections")}
            {loading && <div className="kh-skel kh-skel-chart" />}
            {firstRun && <p className="kh-empty">Nothing to sort yet.</p>}
            {ready && <div className="kh-kinds" ref={kindsEl} />}
            {ready && s && s.mostFixes && (
              <dl className="kh-well">
                <div>
                  <dt>Per talk</dt>
                  <dd className="num">{(s.corrections / s.conversations.length).toFixed(1)}</dd>
                </div>
                <div>
                  <dt>Per 10 min spoken</dt>
                  <dd className="num">{((s.corrections / s.totalMinutes) * 10).toFixed(1)}</dd>
                </div>
                <div>
                  <dt>Most in one talk</dt>
                  <dd>
                    {s.mostFixes.subject} · <span className="num">{s.mostFixes.corrections.length}</span>
                  </dd>
                </div>
              </dl>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
