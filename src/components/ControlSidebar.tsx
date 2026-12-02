"use client";

import {
  SlidersHorizontal,
  Volume2,
  Mic,
  RotateCcw,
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
  onResetConversation: () => void;
}

const JLPT_LEVELS: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];

const ENGINE_OPTIONS: Array<{ id: VoiceEngine; label: string }> = [
  { id: "auto", label: "Auto (Best Available)" },
  { id: "voicevox", label: "VOICEVOX (Local Anime)" },
  { id: "gemini", label: "Gemini Native TTS" },
  { id: "elevenlabs", label: "ElevenLabs" },
  { id: "browser", label: "Browser Built-in" },
];

export function ControlSidebar({
  settings,
  health,
  open,
  onClose,
  onUpdate,
  onSelectTopic,
  onResetConversation,
}: ControlSidebarProps) {
  const jlptMeta = JLPT_GUIDELINES[settings.jlptLevel];

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[312px] flex-col border-r border-[#1B2230] bg-[#0C0F14] transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between border-b border-[#1B2230] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2DD4BF]/35 bg-[#2DD4BF]/10 font-jp text-sm font-bold text-[#2DD4BF]">
              黒
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-semibold tracking-wide text-[#ECEAE4]">
                  KURO
                </h1>
                <span className="font-mono text-[10px] text-[#64748B]">
                  v1.0
                </span>
              </div>
              <p className="text-[11px] text-[#8B92A0]">
                Voice Japanese Mentor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#8B92A0] hover:bg-[#161C27] hover:text-[#ECEAE4] lg:hidden"
            aria-label="Close controls"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable controls */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* 1. Speech Register */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#8B92A0]">
                Speech Register
              </span>
              <span className="font-jp text-[11px] text-[#2DD4BF]">
                {settings.register === "casual" ? "タメ口" : "敬語"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#1E2533] bg-[#090B0E] p-1">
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
                    onClick={() => onUpdate({ register: item.id })}
                    className={`rounded-md px-2.5 py-2 text-left transition-colors ${
                      active
                        ? "bg-[#152226] text-[#ECEAE4] ring-1 ring-[#2DD4BF]/40"
                        : "text-[#8B92A0] hover:bg-[#12161F] hover:text-[#CBD5E1]"
                    }`}
                  >
                    <div className="text-xs font-semibold">{item.title}</div>
                    <div className="font-jp text-[10px] opacity-75">
                      {item.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. JLPT Level */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#8B92A0]">
                JLPT Difficulty
              </span>
              <span className="rounded bg-[#EAB308]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FDE047]">
                {settings.jlptLevel}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1 rounded-lg border border-[#1E2533] bg-[#090B0E] p-1">
              {JLPT_LEVELS.map((lvl) => {
                const active = settings.jlptLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdate({ jlptLevel: lvl })}
                    className={`rounded-md py-1.5 font-mono text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#2DD4BF] text-[#090B0E]"
                        : "text-[#8B92A0] hover:bg-[#141923] hover:text-[#ECEAE4]"
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-[#7B8494]">
              {jlptMeta.shortDesc}
            </p>
          </section>

          {/* 3. Topic / Scenario */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#8B92A0]">
                Topic & Scenario
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {TOPIC_SCENARIOS.map((topic) => {
                const active =
                  !settings.customTopic.trim() && settings.topicId === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => onSelectTopic(topic.id)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? "border-[#2DD4BF]/45 bg-[#122024] text-[#ECEAE4]"
                        : "border-[#1C2330] bg-[#10141B] text-[#94A3B8] hover:border-[#2B3548] hover:text-[#ECEAE4]"
                    }`}
                  >
                    <div className="truncate text-xs font-medium">
                      {topic.title}
                    </div>
                    <div className="truncate font-jp text-[10px] text-[#64748B]">
                      {topic.jpTitle}
                    </div>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={settings.customTopic}
              onChange={(e) => onUpdate({ customTopic: e.target.value })}
              placeholder="Or type any custom topic…"
              className="mt-2 w-full rounded-lg border border-[#1E2533] bg-[#090B0E] px-3 py-1.5 text-xs text-[#ECEAE4] placeholder-[#525B6B] focus:border-[#2DD4BF]/50 focus:outline-none"
            />
          </section>

          {/* 4. Anime Voice Persona & TTS */}
          <section className="space-y-3 border-t border-[#1B2230] pt-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-[#8B92A0]">
              <Volume2 className="h-3.5 w-3.5 text-[#2DD4BF]" />
              Anime Voice & Speed
            </div>

            <div className="space-y-1.5">
              {(Object.keys(VOICE_PRESETS) as VoicePresetId[]).map((id) => {
                const preset = VOICE_PRESETS[id];
                const active = settings.voicePreset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdate({ voicePreset: id })}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-[#2DD4BF]/45 bg-[#122024] text-[#ECEAE4]"
                        : "border-[#1C2330] bg-[#10141B] text-[#94A3B8] hover:border-[#2B3548]"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{preset.name}</div>
                      <div className="text-[10px] text-[#7B8494]">
                        {preset.role}
                      </div>
                    </div>
                    <span className="font-jp text-[11px] text-[#2DD4BF]/85">
                      {preset.jpName}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Speaking Speed */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-[#8B92A0]">Speaking Speed</span>
                <span className="font-mono text-[#2DD4BF]">
                  {settings.speakingSpeed.toFixed(2)}x
                </span>
              </div>
              <input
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
              <div className="flex justify-between font-mono text-[10px] text-[#525B6B]">
                <span>0.75x</span>
                <span>1.00x</span>
                <span>1.25x</span>
              </div>
            </div>

            {/* TTS Engine */}
            <div>
              <label className="mb-1 block text-[11px] text-[#8B92A0]">
                Voice Engine
              </label>
              <select
                value={settings.voiceEngine}
                onChange={(e) =>
                  onUpdate({ voiceEngine: e.target.value as VoiceEngine })
                }
                className="w-full rounded-lg border border-[#1E2533] bg-[#090B0E] px-2.5 py-1.5 text-xs text-[#ECEAE4] focus:border-[#2DD4BF]/50 focus:outline-none"
              >
                {ENGINE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {health && (
                <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      health.voicevox
                        ? "bg-[#2DD4BF]/15 text-[#2DD4BF]"
                        : "bg-[#151A24] text-[#64748B]"
                    }`}
                  >
                    VOICEVOX {health.voicevox ? "ON" : "OFF"}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      health.gemini
                        ? "bg-[#2DD4BF]/15 text-[#2DD4BF]"
                        : "bg-[#151A24] text-[#64748B]"
                    }`}
                  >
                    GEMINI {health.gemini ? "ON" : "DEMO"}
                  </span>
                  {health.elevenlabs && (
                    <span className="rounded bg-[#2DD4BF]/15 px-1.5 py-0.5 text-[#2DD4BF]">
                      11LABS ON
                    </span>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 5. Input / Listening Mode */}
          <section className="space-y-2.5 border-t border-[#1B2230] pt-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-[#8B92A0]">
              <Mic className="h-3.5 w-3.5 text-[#F97316]" />
              Voice Input Mode
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#1E2533] bg-[#090B0E] p-1">
              {(
                [
                  { id: "jarvis", label: "Jarvis", icon: Radio },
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
                    onClick={() => onUpdate({ inputMode: m.id })}
                    className={`flex flex-col items-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                      active
                        ? "bg-[#1B1714] text-[#FDBA74] ring-1 ring-[#F97316]/45"
                        : "text-[#8B92A0] hover:bg-[#141923] hover:text-[#ECEAE4]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-snug text-[#7B8494]">
              {settings.inputMode === "jarvis"
                ? "Hands-free continuous listening. Pauses automatically while Kuro speaks."
                : settings.inputMode === "ptt"
                  ? "Hold the mic button or Spacebar to speak, release to send."
                  : "Sends raw mic audio directly to Gemini for acoustic pronunciation & pitch coaching."}
            </p>

            {/* STT Language */}
            {settings.inputMode !== "audio" && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#8B92A0]">STT Language</span>
                <div className="flex gap-1">
                  {(
                    [
                      { id: "auto", label: "Auto" },
                      { id: "ja-JP", label: "JA" },
                      { id: "en-US", label: "EN" },
                    ] as Array<{ id: SttLanguage; label: string }>
                  ).map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => onUpdate({ sttLanguage: lang.id })}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                        settings.sttLanguage === lang.id
                          ? "bg-[#2DD4BF]/20 text-[#2DD4BF] ring-1 ring-[#2DD4BF]/40"
                          : "bg-[#12161F] text-[#7B8494] hover:text-[#ECEAE4]"
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer reset */}
        <div className="border-t border-[#1B2230] p-3">
          <button
            type="button"
            onClick={onResetConversation}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#232C3C] bg-[#11151E] py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#2DD4BF]/40 hover:text-[#ECEAE4] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Conversation
          </button>
        </div>
      </aside>
    </>
  );
}

export function MobileControlsTrigger({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#222B3B] bg-[#11151D] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#2DD4BF]/40 lg:hidden"
    >
      <SlidersHorizontal className="h-3.5 w-3.5 text-[#2DD4BF]" />
      Controls
    </button>
  );
}
