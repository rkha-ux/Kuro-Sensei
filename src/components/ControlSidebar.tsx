"use client";

import {
  SlidersHorizontal,
  X,
  Radio,
  Keyboard,
  AudioLines,
} from "lucide-react";
import {
  JLPT_GUIDELINES,
  TOPIC_SCENARIOS,
  VOICE_PRESETS,
} from "@/lib/presets";
import type {
  HealthStatus,
  InputMode,
  JlptLevel,
  SpeechRegister,
  SttLanguage,
  TutorSettings,
  VoiceEngine,
  VoicePresetId,
} from "@/lib/types";

interface ControlSidebarProps {
  settings: TutorSettings;
  health: HealthStatus | null;
  open: boolean;
  onClose: () => void;
  onUpdate: (patch: Partial<TutorSettings>) => void;
  onSelectTopic: (topicId: string) => void;
}

const JLPT_LEVELS: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];

const ENGINE_OPTIONS: Array<{ id: VoiceEngine; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "voicevox", label: "VOICEVOX (local)" },
  { id: "gemini", label: "Gemini Native TTS" },
  { id: "elevenlabs", label: "ElevenLabs" },
  { id: "browser", label: "Browser" },
];

/* shared looks: a segmented track on the panel tone, its selected option one step lighter */
const TRACK = "grid gap-1 rounded-full bg-surface p-1";
const SEG = "h-9 rounded-full text-[13px] font-medium transition-colors";
const SEG_ON = "bg-raised text-ink";
const SEG_OFF = "text-faint hover:text-ink";
/* list rows: a grey pill marks the selection, the label brightens */
const ROW = "flex w-full items-center justify-between gap-3 rounded-xl px-3 text-left transition-colors";
const ROW_ON = "bg-surface text-ink";
const ROW_OFF = "text-muted hover:bg-surface/60 hover:text-ink";

function GroupLabel({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <h3 className="text-[13px] font-normal text-faint">{children}</h3>
      {aside}
    </div>
  );
}

export function ControlSidebar({
  settings,
  health,
  open,
  onClose,
  onUpdate,
  onSelectTopic,
}: ControlSidebarProps) {
  const jlptMeta = JLPT_GUIDELINES[settings.jlptLevel];

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/70"
        />
      )}

      <aside
        id="chotto-settings"
        aria-label="Settings"
        aria-hidden={!open}
        className={`fixed inset-y-0 right-0 z-40 flex w-[min(100%,380px)] flex-col border-l border-line bg-ground transition-[transform,visibility] duration-200 ${
          open ? "visible translate-x-0" : "invisible translate-x-full"
        }`}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-line pl-5 pr-2">
          <h2 className="text-[15px] font-medium text-ink">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable settings */}
        <div className="flex-1 space-y-7 overflow-y-auto px-4 py-5">
          {/* Politeness */}
          <section>
            <GroupLabel>Politeness</GroupLabel>
            <div className={`${TRACK} grid-cols-2`}>
              {(
                [
                  { id: "casual", title: "Casual", sub: "タメ口" },
                  { id: "formal", title: "Formal", sub: "です・ます" },
                ] as Array<{ id: SpeechRegister; title: string; sub: string }>
              ).map((item) => {
                const active = settings.register === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdate({ register: item.id })}
                    className={`${SEG} inline-flex items-center justify-center gap-1.5 ${active ? SEG_ON : SEG_OFF}`}
                  >
                    {item.title}
                    <span className="font-jp text-xs font-normal text-faint">{item.sub}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* JLPT level */}
          <section>
            <GroupLabel>JLPT level</GroupLabel>
            <div className={`${TRACK} grid-cols-5`}>
              {JLPT_LEVELS.map((lvl) => {
                const active = settings.jlptLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdate({ jlptLevel: lvl })}
                    className={`${SEG} tabular-nums ${active ? SEG_ON : SEG_OFF}`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 px-1 text-[13px] text-faint">{jlptMeta.shortDesc}</p>
          </section>

          {/* Topic */}
          <section>
            <GroupLabel>Topic</GroupLabel>
            <div className="space-y-0.5">
              {TOPIC_SCENARIOS.map((topic) => {
                const active =
                  !settings.customTopic.trim() && settings.topicId === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectTopic(topic.id)}
                    className={`${ROW} h-10 ${active ? ROW_ON : ROW_OFF}`}
                  >
                    <span className="shrink-0 text-sm font-medium">{topic.title}</span>
                    <span className="min-w-0 truncate font-jp text-[13px] text-faint">{topic.jpTitle}</span>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={settings.customTopic}
              onChange={(e) => onUpdate({ customTopic: e.target.value })}
              placeholder="Or type your own topic"
              aria-label="Your own topic"
              className="mt-2 h-10 w-full rounded-full border border-control bg-ground px-4 text-sm text-ink placeholder-faint focus:border-ink focus:outline-none"
            />
          </section>

          {/* Voice */}
          <section className="space-y-4">
            <div>
              <GroupLabel>Voice</GroupLabel>
              <div className="space-y-0.5">
                {(Object.keys(VOICE_PRESETS) as VoicePresetId[]).map((id) => {
                  const preset = VOICE_PRESETS[id];
                  const active = settings.voicePreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdate({ voicePreset: id })}
                      className={`${ROW} min-h-12 py-1.5 ${active ? ROW_ON : ROW_OFF}`}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{preset.name}</span>
                        <span className="block text-[13px] text-faint">{preset.role}</span>
                      </span>
                      <span className="font-jp text-[13px] text-faint">{preset.jpName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Speaking speed */}
            <div className="px-1">
              <div className="mb-1.5 flex items-center justify-between text-[13px]">
                <label htmlFor="chotto-speed" className="text-faint">
                  Speed
                </label>
                <span className="tabular-nums text-ink tabular-nums">
                  {settings.speakingSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                id="chotto-speed"
                type="range"
                min={0.75}
                max={1.25}
                step={0.05}
                value={settings.speakingSpeed}
                onChange={(e) =>
                  onUpdate({ speakingSpeed: parseFloat(e.target.value) })
                }
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between tabular-nums text-[11px] text-faint">
                <span>0.75x</span>
                <span>1.00x</span>
                <span>1.25x</span>
              </div>
            </div>

            {/* TTS engine */}
            <div className="px-1">
              <label htmlFor="chotto-engine" className="mb-1.5 block text-[13px] text-faint">
                Engine
              </label>
              <select
                id="chotto-engine"
                value={settings.voiceEngine}
                onChange={(e) =>
                  onUpdate({ voiceEngine: e.target.value as VoiceEngine })
                }
                className="h-10 w-full rounded-full border border-control bg-ground px-4 text-sm text-ink focus:border-ink focus:outline-none"
              >
                {ENGINE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {health && (
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-faint">
                  <li className="inline-flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${health.voicevox ? "bg-positive" : "bg-control"}`} />
                    VOICEVOX {health.voicevox ? "on" : "off"}
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${health.gemini ? "bg-positive" : "bg-warn"}`} />
                    Gemini {health.gemini ? "on" : "demo"}
                  </li>
                  {health.elevenlabs && (
                    <li className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-positive" />
                      ElevenLabs on
                    </li>
                  )}
                </ul>
              )}
            </div>
          </section>

          {/* Input mode */}
          <section className="space-y-2">
            <GroupLabel>Input mode</GroupLabel>
            <div className={`${TRACK} grid-cols-3`}>
              {(
                [
                  { id: "jarvis", label: "Hands-free", icon: Radio },
                  { id: "ptt", label: "Push", icon: Keyboard },
                  { id: "audio", label: "Audio", icon: AudioLines },
                ] as Array<{
                  id: InputMode;
                  label: string;
                  icon: typeof Radio;
                }>
              ).map((m) => {
                const Icon = m.icon;
                const active = settings.inputMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdate({ inputMode: m.id })}
                    className={`${SEG} inline-flex items-center justify-center gap-1.5 ${active ? SEG_ON : SEG_OFF}`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {m.label}
                  </button>
                );
              })}
            </div>
            <p className="px-1 text-[13px] leading-5 text-faint">
              {settings.inputMode === "jarvis"
                ? "Listens all the time and pauses while ChottoBot talks."
                : settings.inputMode === "ptt"
                  ? "Hold the mic button or Space to talk. Release to send."
                  : "Sends your recording to Gemini so it can check pronunciation and pitch accent."}
            </p>

            {/* Recognition language */}
            {settings.inputMode !== "audio" && (
              <div className="flex items-center justify-between gap-3 px-1 pt-1">
                <span className="text-[13px] text-faint">Recognition language</span>
                <div className="flex gap-1 rounded-full bg-surface p-1">
                  {(
                    [
                      { id: "auto", label: "Auto" },
                      { id: "ja-JP", label: "JA" },
                      { id: "en-US", label: "EN" },
                    ] as Array<{ id: SttLanguage; label: string }>
                  ).map((lang) => {
                    const active = settings.sttLanguage === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdate({ sttLanguage: lang.id })}
                        className={`h-7 rounded-full px-2.5 text-[13px] font-medium transition-colors ${active ? SEG_ON : SEG_OFF}`}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

      </aside>
    </>
  );
}

export function SettingsButton({ onClick, open }: { onClick: () => void; open: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls="chotto-settings"
      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium text-ink transition-colors hover:bg-surface sm:h-9"
    >
      <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} />
      <span className="hidden sm:inline">Settings</span>
      <span className="sm:hidden sr-only">Settings</span>
    </button>
  );
}
