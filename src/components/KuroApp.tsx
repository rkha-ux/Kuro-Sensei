"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Languages,
  Gauge,
  Radio,
  Square,
  AudioLines,
  AlertCircle,
} from "lucide-react";
import { DEFAULT_SETTINGS, TOPIC_SCENARIOS } from "@/lib/presets";
import type {
  HealthStatus,
  TutorApiResponse,
  TutorMessage,
  TutorMood,
  TutorSettings,
} from "@/lib/types";
import { useVoiceOutput } from "@/hooks/useVoiceOutput";
import { useVoiceInput, type VoiceSubmission } from "@/hooks/useVoiceInput";
import { JarvisOrb, type OrbState } from "./JarvisOrb";
import { FuriganaText } from "./FuriganaText";
import { CorrectionCard } from "./CorrectionCard";
import { ControlSidebar, MobileControlsTrigger } from "./ControlSidebar";

function createGreetingMessage(
  topicId: string,
  register: TutorSettings["register"],
  id = `greet-${Date.now()}`
): TutorMessage {
  const topic =
    TOPIC_SCENARIOS.find((t) => t.id === topicId) ?? TOPIC_SCENARIOS[0];
  const g = register === "casual" ? topic.greetingCasual : topic.greetingFormal;
  return {
    id,
    role: "assistant",
    timestamp: 0,
    plainText: g.plain,
    segments: g.segments,
    romaji: g.romaji,
    englishTranslation: g.english,
    mood: "happy",
  };
}

export function KuroApp() {
  const [settings, setSettings] = useState<TutorSettings>(DEFAULT_SETTINGS);
  const [messages, setMessages] = useState<TutorMessage[]>(() => [
    createGreetingMessage(
      DEFAULT_SETTINGS.topicId,
      DEFAULT_SETTINGS.register,
      "greet-initial"
    ),
  ]);
  const [revealedTranslations, setRevealedTranslations] = useState<
    Record<string, boolean>
  >({});
  const [inputText, setInputText] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef(messages);
  const settingsRef = useRef(settings);
  messagesRef.current = messages;
  settingsRef.current = settings;

  // Fetch backend health status on mount
  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthStatus | null) => {
        if (data) setHealth(data);
      })
      .catch(() => {});
  }, []);

  // Auto-scroll transcript
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  const voiceOut = useVoiceOutput({
    engine: settings.voiceEngine,
    preset: settings.voicePreset,
    speed: settings.speakingSpeed,
  });

  const handleSendTurn = useCallback(
    async (submission: VoiceSubmission) => {
      const text = submission.transcript.trim();
      const hasAudio = Boolean(
        submission.audioBase64 && submission.audioMimeType
      );
      if (!text && !hasAudio) return;

      setApiError(null);
      voiceOut.stop();

      const userMsgId = `user-${Date.now()}`;
      const optimisticUserMsg: TutorMessage = {
        id: userMsgId,
        role: "user",
        timestamp: Date.now(),
        plainText: text || "🎙️ Voice message (analyzing pronunciation…)",
        inputAudioUsed: hasAudio,
      };

      const historySnapshot = messagesRef.current.map((m) => ({
        role: m.role,
        plainText: m.plainText,
      }));

      setMessages((prev) => [...prev, optimisticUserMsg]);
      setIsThinking(true);

      try {
        const cur = settingsRef.current;
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: historySnapshot,
            register: cur.register,
            jlptLevel: cur.jlptLevel,
            topicId: cur.topicId,
            customTopic: cur.customTopic,
            voicePreset: cur.voicePreset,
            audioBase64: submission.audioBase64,
            audioMimeType: submission.audioMimeType,
          }),
        });

        const data = (await res.json()) as TutorApiResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Failed to get response from Kuro.");
        }

        // If raw audio was sent, update the user's bubble with Gemini's exact transcription
        if (hasAudio && data.transcribedUserSpeech?.trim()) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === userMsgId
                ? { ...m, plainText: data.transcribedUserSpeech!.trim() }
                : m
            )
          );
        }

        const assistantMsg: TutorMessage = {
          id: `kuro-${Date.now()}`,
          role: "assistant",
          timestamp: Date.now(),
          plainText: data.plainJapanese,
          segments: data.japaneseSegments,
          romaji: data.romaji,
          englishTranslation: data.englishTranslation,
          spokenFeedbackEn: data.spokenFeedbackEn,
          correction: data.hasCorrection ? data.correction : undefined,
          mood: data.mood || "neutral",
          suggestedReplies: data.suggestedReplies || [],
          isDemo: data.isDemo,
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (settingsRef.current.autoSpeak) {
          voiceOut
            .speakTurn(data.spokenFeedbackEn, data.plainJapanese)
            .catch(() => {});
        }
      } catch (err) {
        setApiError(
          err instanceof Error ? err.message : "Something went wrong."
        );
      } finally {
        setIsThinking(false);
      }
    },
    [voiceOut]
  );

  const voiceIn = useVoiceInput({
    mode: settings.inputMode,
    language: settings.sttLanguage,
    paused: voiceOut.isSpeaking || isThinking,
    onSubmit: handleSendTurn,
  });

  // Spacebar Push-to-Talk shortcut (when not focused in an input/textarea)
  useEffect(() => {
    if (settings.inputMode === "jarvis") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      voiceOut.stop();
      voiceIn.startManualCapture();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      voiceIn.stopManualCapture();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [settings.inputMode, voiceIn, voiceOut]);

  const handleUpdateSettings = useCallback((patch: Partial<TutorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectTopic = useCallback(
    (topicId: string) => {
      voiceOut.stop();
      setSettings((prev) => ({ ...prev, topicId, customTopic: "" }));
      setMessages([createGreetingMessage(topicId, settingsRef.current.register)]);
      setRevealedTranslations({});
      setApiError(null);
    },
    [voiceOut]
  );

  const handleResetConversation = useCallback(() => {
    voiceOut.stop();
    setMessages([
      createGreetingMessage(
        settingsRef.current.topicId,
        settingsRef.current.register
      ),
    ]);
    setRevealedTranslations({});
    setApiError(null);
  }, [voiceOut]);

  const handleOrbClick = () => {
    if (voiceOut.isSpeaking) {
      voiceOut.stop();
      return;
    }
    if (settings.inputMode === "jarvis") {
      voiceIn.toggleJarvis();
    } else if (voiceIn.isListening) {
      voiceIn.stopManualCapture();
    } else {
      voiceIn.startManualCapture();
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isThinking) return;
    setInputText("");
    handleSendTurn({ transcript: trimmed });
  };

  const latestAssistant = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");
  const currentMood: TutorMood = latestAssistant?.mood || "neutral";

  const orbState: OrbState = isThinking
    ? "thinking"
    : voiceOut.isSpeaking
      ? "speaking"
      : voiceIn.isListening
        ? "listening"
        : "idle";

  const activeTopic =
    TOPIC_SCENARIOS.find((t) => t.id === settings.topicId) ??
    TOPIC_SCENARIOS[0];

  const statusText =
    orbState === "thinking"
      ? "Kuro is thinking…"
      : orbState === "speaking"
        ? `Speaking (${voiceOut.activeEngine}) · Tap orb to interrupt`
        : orbState === "listening"
          ? settings.inputMode === "audio"
            ? "Recording audio for pronunciation check…"
            : settings.inputMode === "jarvis"
              ? "Jarvis Hands-Free · Listening…"
              : "Listening… release to send"
          : settings.inputMode === "jarvis"
            ? voiceIn.jarvisArmed
              ? "Jarvis Armed · Ready"
              : "Tap orb to start Hands-Free Jarvis"
            : settings.inputMode === "audio"
              ? "Tap or hold Space for Acoustic Audio"
              : "Hold mic or Spacebar to speak";

  return (
    <div className="flex h-screen overflow-hidden bg-[#090B0E] text-[#ECEAE4]">
      {/* Left Control Rail */}
      <ControlSidebar
        settings={settings}
        health={health}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onUpdate={handleUpdateSettings}
        onSelectTopic={handleSelectTopic}
        onResetConversation={handleResetConversation}
      />

      {/* Main Stage */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top HUD Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1B2230] bg-[#0C0F14]/90 px-4 py-2.5 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <MobileControlsTrigger onClick={() => setSidebarOpen(true)} />
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1E2533] bg-[#11151E] px-2.5 py-1 text-xs font-medium text-[#CBD5E1]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
              {settings.customTopic.trim() || activeTopic.title}
            </span>
            <span className="hidden sm:inline-flex rounded-md border border-[#EAB308]/25 bg-[#EAB308]/10 px-2 py-1 font-mono text-[11px] font-semibold text-[#FDE047]">
              JLPT {settings.jlptLevel}
            </span>
            <span className="hidden sm:inline-flex rounded-md border border-[#2DD4BF]/25 bg-[#2DD4BF]/10 px-2 py-1 font-jp text-[11px] text-[#7DD3C7]">
              {settings.register === "casual" ? "タメ口 Casual" : "敬語 Formal"}
            </span>
          </div>

          {/* Learning Aid Toggles */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({ showFurigana: !settings.showFurigana })
              }
              className={`rounded-md border px-2.5 py-1 font-jp text-xs font-medium transition-colors ${
                settings.showFurigana
                  ? "border-[#2DD4BF]/45 bg-[#2DD4BF]/15 text-[#2DD4BF]"
                  : "border-[#1E2533] bg-[#10141B] text-[#7B8494] hover:text-[#CBD5E1]"
              }`}
              title="Toggle Furigana readings above Kanji"
            >
              ふりがな
            </button>

            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({ showRomaji: !settings.showRomaji })
              }
              className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                settings.showRomaji
                  ? "border-[#2DD4BF]/45 bg-[#2DD4BF]/15 text-[#2DD4BF]"
                  : "border-[#1E2533] bg-[#10141B] text-[#7B8494] hover:text-[#CBD5E1]"
              }`}
              title="Toggle Romaji transcription"
            >
              Romaji
            </button>

            <button
              type="button"
              onClick={() => {
                if (settings.autoSpeak) voiceOut.stop();
                handleUpdateSettings({ autoSpeak: !settings.autoSpeak });
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                settings.autoSpeak
                  ? "border-[#2DD4BF]/45 bg-[#2DD4BF]/15 text-[#2DD4BF]"
                  : "border-[#1E2533] bg-[#10141B] text-[#7B8494] hover:text-[#CBD5E1]"
              }`}
              title="Toggle automatic voice playback"
            >
              {settings.autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Voice</span>
            </button>
          </div>
        </header>

        {/* Demo Mode Banner (shown only if GEMINI_API_KEY is not configured) */}
        {health && !health.gemini && (
          <div className="flex items-center justify-between gap-2 border-b border-[#EAB308]/25 bg-[#EAB308]/[0.07] px-4 py-1.5 text-xs text-[#FDE047]">
            <span>
              Running in <strong>Demo Mode</strong> — add{" "}
              <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[11px]">
                GEMINI_API_KEY
              </code>{" "}
              to <code className="font-mono text-[11px]">.env.local</code> for
              live Gemini AI tutoring.
            </span>
          </div>
        )}

        {/* Jarvis Orb Centerpiece */}
        <section className="relative flex flex-col items-center justify-center border-b border-[#161C28] bg-[radial-gradient(ellipse_at_center,rgba(45,212,191,0.06)_0%,rgba(9,11,14,0)_70%)] px-4 py-4">
          <JarvisOrb
            state={orbState}
            mood={currentMood}
            getInputLevel={voiceIn.getInputLevel}
            getOutputLevel={voiceOut.getOutputLevel}
            onClick={handleOrbClick}
            size={184}
          />

          {/* Live Status & Interim Speech */}
          <div className="mt-2 flex flex-col items-center text-center">
            <div className="flex items-center gap-2 font-mono text-[11px] tracking-wide text-[#94A3B8]">
              <span
                className={`h-2 w-2 rounded-full ${
                  orbState === "listening"
                    ? "bg-[#F97316] animate-pulse"
                    : orbState === "speaking"
                      ? "bg-[#2DD4BF] animate-pulse"
                      : orbState === "thinking"
                        ? "bg-[#EAB308] animate-pulse"
                        : "bg-[#475569]"
                }`}
              />
              {statusText}
            </div>

            {voiceIn.interimTranscript && (
              <div className="mt-2 max-w-xl rounded-lg border border-[#F97316]/30 bg-[#14171F] px-3.5 py-1.5 font-jp text-sm text-[#FDBA74]">
                {voiceIn.interimTranscript}
              </div>
            )}

            {/* Quick Voice Action Controls */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {settings.inputMode === "jarvis" ? (
                <button
                  type="button"
                  onClick={voiceIn.toggleJarvis}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                    voiceIn.jarvisArmed
                      ? "border border-[#F97316]/50 bg-[#F97316]/20 text-[#FDBA74] shadow-[0_0_20px_rgba(249,115,22,0.18)]"
                      : "border border-[#2DD4BF]/40 bg-[#112224] text-[#2DD4BF] hover:bg-[#162E31]"
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" />
                  {voiceIn.jarvisArmed
                    ? "Hands-Free Active (Stop)"
                    : "Start Jarvis Hands-Free"}
                </button>
              ) : (
                <button
                  type="button"
                  onMouseDown={() => {
                    voiceOut.stop();
                    voiceIn.startManualCapture();
                  }}
                  onMouseUp={() => voiceIn.stopManualCapture()}
                  onMouseLeave={() => {
                    if (voiceIn.isListening) voiceIn.stopManualCapture();
                  }}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    voiceOut.stop();
                    voiceIn.startManualCapture();
                  }}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    voiceIn.stopManualCapture();
                  }}
                  className={`inline-flex select-none items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                    voiceIn.isListening
                      ? "border border-[#F97316]/60 bg-[#F97316]/25 text-[#FDBA74]"
                      : "border border-[#2DD4BF]/40 bg-[#112224] text-[#2DD4BF] hover:bg-[#162E31]"
                  }`}
                >
                  {settings.inputMode === "audio" ? (
                    <AudioLines className="h-3.5 w-3.5" />
                  ) : voiceIn.isListening ? (
                    <Mic className="h-3.5 w-3.5" />
                  ) : (
                    <MicOff className="h-3.5 w-3.5" />
                  )}
                  {voiceIn.isListening
                    ? "Release to Send"
                    : settings.inputMode === "audio"
                      ? "Hold for Acoustic Check"
                      : "Hold to Speak (Space)"}
                </button>
              )}

              {voiceOut.isSpeaking && (
                <button
                  type="button"
                  onClick={voiceOut.stop}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2C3648] bg-[#131822] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#F97316]/50 hover:text-[#FDBA74]"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Interrupt
                </button>
              )}
            </div>

            {(voiceIn.error || apiError) && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs text-red-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{voiceIn.error || apiError}</span>
              </div>
            )}
          </div>
        </section>

        {/* Live Chat & Furigana Transcript */}
        <main className="flex-1 overflow-y-auto px-4 py-5">
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const showEn = Boolean(revealedTranslations[msg.id]);

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm border border-[#243044] bg-[#131924] px-4 py-2.5 text-sm text-[#ECEAE4]">
                      <div className="font-jp leading-relaxed">
                        {msg.plainText}
                      </div>
                      {msg.inputAudioUsed && (
                        <div className="mt-1 flex items-center gap-1 font-mono text-[10px] text-[#2DD4BF]/80">
                          <AudioLines className="h-3 w-3" />
                          Acoustic audio analyzed
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="space-y-2">
                  {/* Pronunciation & Grammar Correction Card */}
                  {msg.correction && (
                    <CorrectionCard
                      correction={msg.correction}
                      showFurigana={settings.showFurigana}
                      jlptLevel={settings.jlptLevel}
                      register={settings.register}
                      onPlayPhrase={(phrase, spd) =>
                        voiceOut.speakSingle(phrase, "ja", spd)
                      }
                    />
                  )}

                  {/* Kuro's Japanese Message */}
                  <div className="rounded-2xl rounded-tl-sm border border-[#1E2635] bg-[#10141C] px-4 py-3.5">
                    <div className="mb-1.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold tracking-wider text-[#2DD4BF]">
                          KURO // 黒
                        </span>
                        {msg.isDemo && (
                          <span className="rounded bg-[#EAB308]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#FDE047]">
                            DEMO
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            voiceOut.speakSingle(msg.plainText, "ja")
                          }
                          className="rounded-md p-1.5 text-[#8B92A0] hover:bg-[#1A2130] hover:text-[#2DD4BF] transition-colors"
                          title="Replay Japanese"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            voiceOut.speakSingle(msg.plainText, "ja", 0.75)
                          }
                          className="rounded-md p-1.5 text-[#8B92A0] hover:bg-[#1A2130] hover:text-[#2DD4BF] transition-colors"
                          title="Replay slowly (0.75x)"
                        >
                          <Gauge className="h-3.5 w-3.5" />
                        </button>
                        {msg.englishTranslation && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedTranslations((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                              showEn
                                ? "bg-[#2DD4BF]/15 text-[#2DD4BF]"
                                : "text-[#8B92A0] hover:bg-[#1A2130] hover:text-[#CBD5E1]"
                            }`}
                            title="Reveal English translation"
                          >
                            <Languages className="h-3.5 w-3.5" />
                            {showEn ? "Hide EN" : "Translate"}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Furigana-annotated Japanese */}
                    <div className="text-[16px] text-[#ECEAE4]">
                      <FuriganaText
                        segments={msg.segments}
                        fallbackText={msg.plainText}
                        showFurigana={settings.showFurigana}
                      />
                    </div>

                    {/* Optional Romaji */}
                    {settings.showRomaji && msg.romaji && (
                      <div className="mt-1.5 font-mono text-xs text-[#7DD3C7]/80">
                        {msg.romaji}
                      </div>
                    )}

                    {/* Optional English Translation Reveal */}
                    {showEn && msg.englishTranslation && (
                      <div className="mt-2.5 border-t border-[#1C2433] pt-2 text-[13px] text-[#A8B3C5]">
                        {msg.englishTranslation}
                      </div>
                    )}
                  </div>

                  {/* Suggested Replies (only on the latest assistant message) */}
                  {msg.id === latestAssistant?.id &&
                    msg.suggestedReplies &&
                    msg.suggestedReplies.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {msg.suggestedReplies.map((reply, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={isThinking}
                            onClick={() =>
                              handleSendTurn({ transcript: reply.plain })
                            }
                            className="group rounded-xl border border-[#1E2635] bg-[#0D1118] px-3 py-1.5 text-left transition-colors hover:border-[#2DD4BF]/45 hover:bg-[#111E22] disabled:opacity-50"
                          >
                            <div className="text-xs text-[#ECEAE4]">
                              <FuriganaText
                                segments={reply.segments}
                                fallbackText={reply.plain}
                                showFurigana={settings.showFurigana}
                              />
                            </div>
                            <div className="text-[10px] text-[#7B8494] group-hover:text-[#94A3B8]">
                              {reply.english}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              );
            })}

            {isThinking && (
              <div className="flex items-center gap-2 text-xs text-[#8B92A0]">
                <span className="h-2 w-2 rounded-full bg-[#EAB308] animate-ping" />
                <span className="font-mono">
                  Kuro is analyzing your Japanese…
                </span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        </main>

        {/* Bottom Quick Input Bar */}
        <footer className="border-t border-[#1B2230] bg-[#0C0F14] px-4 py-3">
          <form
            onSubmit={handleFormSubmit}
            className="mx-auto flex max-w-3xl items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder='Speak above, or type Japanese / ask "How do you say X in Japanese?"…'
              className="flex-1 rounded-xl border border-[#1E2635] bg-[#090B0E] px-4 py-2.5 text-sm text-[#ECEAE4] placeholder-[#5B6475] focus:border-[#2DD4BF]/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isThinking}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2DD4BF] px-4 py-2.5 text-sm font-semibold text-[#090B0E] transition-colors hover:bg-[#5EEAD4] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
}
