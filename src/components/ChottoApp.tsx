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
  RotateCcw,
} from "lucide-react";
import { DEFAULT_SETTINGS, TOPIC_SCENARIOS, VOICE_PRESETS } from "@/lib/presets";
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
import { ControlSidebar, SettingsButton } from "./ControlSidebar";
import { ChottoMark } from "./ChottoMark";
import { AppNav } from "./AppNav";
import { HistoryButton, HistoryPanel } from "./HistoryPanel";
import {
  hasUserTurn,
  loadChats,
  newChatId,
  saveChats,
  titleFromMessages,
  type SavedChat,
} from "@/lib/chatHistory";

const HISTORY_OPEN_KEY = "chottobot.historyOpen";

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

export function ChottoApp() {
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

  // Chat history: saved conversations, the one on screen, and the panel's open state
  const [chats, setChats] = useState<SavedChat[]>([]);
  const [chatsLoaded, setChatsLoaded] = useState(false);
  const [chatId, setChatId] = useState<string>("chat-initial");
  const [historyMobileOpen, setHistoryMobileOpen] = useState(false);
  const [historyDesktopOpen, setHistoryDesktopOpen] = useState(true);
  const chatIdRef = useRef(chatId);
  chatIdRef.current = chatId;

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef(messages);
  const settingsRef = useRef(settings);
  // Replies are only read aloud once the learner has started voice themself (the orb, hands-free or push-to-talk).
  // Until then, typing to ChottoBot stays silent; after that, voice stays on for the rest of the visit.
  const voiceStartedRef = useRef(false);
  const markVoiceStarted = useCallback(() => {
    voiceStartedRef.current = true;
  }, []);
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

  // Escape closes the settings sheet or the history drawer
  useEffect(() => {
    if (!sidebarOpen && !historyMobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSidebarOpen(false);
      setHistoryMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarOpen, historyMobileOpen]);

  // Load saved chats and the sidebar preference once, in the browser
  useEffect(() => {
    setChats(loadChats());
    setChatId(newChatId());
    try {
      if (window.localStorage.getItem(HISTORY_OPEN_KEY) === "0") setHistoryDesktopOpen(false);
    } catch {
      // storage blocked: keep the default
    }
    setChatsLoaded(true);
  }, []);

  useEffect(() => {
    if (chatsLoaded) saveChats(chats);
  }, [chats, chatsLoaded]);

  // Save the conversation on screen once the learner has said something
  useEffect(() => {
    if (!chatsLoaded || !hasUserTurn(messages)) return;
    const topic =
      TOPIC_SCENARIOS.find((t) => t.id === settings.topicId) ?? TOPIC_SCENARIOS[0];
    const fallbackTitle = settings.customTopic.trim() || topic.title;
    const lastTime = Math.max(...messages.map((m) => m.timestamp || 0)) || Date.now();
    setChats((prev) => {
      const existing = prev.find((c) => c.id === chatId);
      const updated: SavedChat = {
        id: chatId,
        title: existing?.titleLocked
          ? existing.title
          : titleFromMessages(messages, fallbackTitle),
        titleLocked: existing?.titleLocked,
        topicId: settings.topicId,
        customTopic: settings.customTopic,
        register: settings.register,
        jlptLevel: settings.jlptLevel,
        createdAt: existing?.createdAt ?? Date.now(),
        updatedAt: lastTime,
        messages,
      };
      return [updated, ...prev.filter((c) => c.id !== chatId)];
    });
  }, [
    chatsLoaded,
    messages,
    chatId,
    settings.topicId,
    settings.customTopic,
    settings.register,
    settings.jlptLevel,
  ]);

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
        plainText: text || "Voice message (checking pronunciation…)",
        inputAudioUsed: hasAudio,
      };

      const sentChatId = chatIdRef.current;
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
          throw new Error(data.error || "ChottoBot didn't reply. Try again.");
        }

        // If raw audio was sent, update the user's bubble with Gemini's exact transcription
        if (
          hasAudio &&
          data.transcribedUserSpeech?.trim() &&
          chatIdRef.current === sentChatId
        ) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === userMsgId
                ? { ...m, plainText: data.transcribedUserSpeech!.trim() }
                : m
            )
          );
        }

        const assistantMsg: TutorMessage = {
          id: `chotto-${Date.now()}`,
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
          slangNotes: data.slangNotes?.length ? data.slangNotes : undefined,
          isDemo: data.isDemo,
        };

        // The learner opened another chat while ChottoBot was thinking: file the reply under the chat it belongs to
        if (chatIdRef.current !== sentChatId) {
          setChats((prev) =>
            prev.map((c) =>
              c.id === sentChatId
                ? {
                    ...c,
                    messages: [...c.messages, assistantMsg],
                    updatedAt: assistantMsg.timestamp,
                  }
                : c
            )
          );
          return;
        }

        setMessages((prev) => [...prev, assistantMsg]);

        if (settingsRef.current.autoSpeak && voiceStartedRef.current) {
          voiceOut
            .speakTurn(data.spokenFeedbackEn, data.plainJapanese)
            .catch(() => {});
        }
      } catch (err) {
        if (chatIdRef.current !== sentChatId) return;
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
      markVoiceStarted();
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
      setChatId(newChatId());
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
    setChatId(newChatId());
    setRevealedTranslations({});
    setApiError(null);
    setHistoryMobileOpen(false);
  }, [voiceOut]);

  const handleOpenChat = useCallback(
    (id: string) => {
      setHistoryMobileOpen(false);
      if (id === chatIdRef.current) return;
      const chat = chats.find((c) => c.id === id);
      if (!chat) return;
      voiceOut.stop();
      setSettings((prev) => ({
        ...prev,
        topicId: chat.topicId,
        customTopic: chat.customTopic,
        register: chat.register,
        jlptLevel: chat.jlptLevel,
      }));
      setMessages(chat.messages);
      setChatId(chat.id);
      setRevealedTranslations({});
      setApiError(null);
      setInputText("");
    },
    [chats, voiceOut]
  );

  const handleRenameChat = useCallback((id: string, title: string) => {
    setChats((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title, titleLocked: true } : c))
    );
  }, []);

  const handleDeleteChat = useCallback(
    (id: string) => {
      setChats((prev) => prev.filter((c) => c.id !== id));
      if (id === chatIdRef.current) {
        voiceOut.stop();
        setMessages([
          createGreetingMessage(
            settingsRef.current.topicId,
            settingsRef.current.register
          ),
        ]);
        setChatId(newChatId());
        setRevealedTranslations({});
        setApiError(null);
      }
    },
    [voiceOut]
  );

  const toggleHistory = useCallback(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setHistoryDesktopOpen((open) => {
        try {
          window.localStorage.setItem(HISTORY_OPEN_KEY, open ? "0" : "1");
        } catch {
          // storage blocked: the choice lasts until reload
        }
        return !open;
      });
    } else {
      setHistoryMobileOpen((open) => !open);
    }
  }, []);

  const closeHistory = useCallback(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setHistoryDesktopOpen(false);
      try {
        window.localStorage.setItem(HISTORY_OPEN_KEY, "0");
      } catch {
        // storage blocked
      }
    } else {
      setHistoryMobileOpen(false);
    }
  }, []);

  const handleOrbClick = () => {
    if (voiceOut.isSpeaking) {
      voiceOut.stop();
      return;
    }
    markVoiceStarted();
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
      ? "ChottoBot is thinking…"
      : orbState === "speaking"
        ? `Speaking (${voiceOut.activeEngine}) · tap the orb to stop`
        : orbState === "listening"
          ? settings.inputMode === "audio"
            ? "Recording for pronunciation check…"
            : settings.inputMode === "jarvis"
              ? "Hands-free · listening…"
              : "Listening… release to send"
          : settings.inputMode === "jarvis"
            ? voiceIn.jarvisArmed
              ? "Hands-free on · go ahead"
              : "Tap the orb to start hands-free mode"
            : settings.inputMode === "audio"
              ? "Tap the orb or hold Space to record"
              : "Hold the mic button or Space to talk";

  /* toggles in the top bar: on = one step lighter and ink, off = faint; no accent on chrome */
  const toggleClass = (on: boolean) =>
    `inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors ${
      on ? "bg-raised text-ink" : "text-faint hover:text-ink"
    }`;

  const activePreset = VOICE_PRESETS[settings.voicePreset];
  /* One centred column for the bar and the page (sheet: "No sidebar", 1088-1208px). At 1440 the column is
     1120px with 160px each side; the bar's mark and its right cluster sit on the column's two edges. */
  const COLUMN = "mx-auto w-full max-w-[1168px] px-4 sm:px-6";

  return (
    <div className="flex h-dvh overflow-hidden bg-ground text-ink">
      {/* Chat history: a sidebar from 1024px, a drawer below */}
      <HistoryPanel
        chats={chats}
        activeId={chatId}
        mobileOpen={historyMobileOpen}
        desktopOpen={historyDesktopOpen}
        onClose={closeHistory}
        onNew={handleResetConversation}
        onOpen={handleOpenChat}
        onRename={handleRenameChat}
        onDelete={handleDeleteChat}
      />

      <div className="flex min-w-0 flex-1 flex-col">
      {/* Top bar: the product on the column's left edge, reading aids and settings on its right edge */}
      <header className="shrink-0">
        <div className={`${COLUMN} flex h-12 items-center justify-between gap-3`}>
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={historyDesktopOpen ? "lg:hidden" : ""}>
              <HistoryButton
                onClick={toggleHistory}
                open={historyMobileOpen}
              />
            </span>
            <a href="/" className="flex items-center gap-2.5" aria-label="ChottoBot home">
              <ChottoMark />
              <span className="hidden text-[15px] font-semibold tracking-[-0.01em] text-ink sm:inline">ChottoBot</span>
            </a>
            <span className="ml-1.5 hidden md:inline-flex">
              <AppNav current="talk" />
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-full bg-surface p-1">
              <button
                type="button"
                aria-pressed={settings.showFurigana}
                onClick={() =>
                  handleUpdateSettings({ showFurigana: !settings.showFurigana })
                }
                className={`${toggleClass(settings.showFurigana)} font-jp`}
                title="Show readings above kanji"
              >
                ふりがな
              </button>
              <button
                type="button"
                aria-pressed={settings.showRomaji}
                onClick={() =>
                  handleUpdateSettings({ showRomaji: !settings.showRomaji })
                }
                className={toggleClass(settings.showRomaji)}
                title="Show romaji"
              >
                Romaji
              </button>
              <button
                type="button"
                aria-pressed={settings.autoSpeak}
                aria-label="Read replies aloud"
                onClick={() => {
                  if (settings.autoSpeak) voiceOut.stop();
                  handleUpdateSettings({ autoSpeak: !settings.autoSpeak });
                }}
                className={toggleClass(settings.autoSpeak)}
                title="Read replies aloud"
              >
                {settings.autoSpeak ? (
                  <Volume2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" strokeWidth={1.5} />
                )}
                <span className="hidden sm:inline">Voice</span>
              </button>
            </div>
            <SettingsButton open={sidebarOpen} onClick={() => setSidebarOpen(true)} />
          </div>
        </div>
      </header>

      {/* Settings sheet */}
      <ControlSidebar
        settings={settings}
        health={health}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onUpdate={handleUpdateSettings}
        onSelectTopic={handleSelectTopic}
      />

      {/* Demo mode notice (shown only if GEMINI_API_KEY is not configured) */}
      {health && !health.gemini && (
        <div className="shrink-0 bg-warn-bg text-[13px] text-warn">
          <p className={`${COLUMN} py-2`}>
            <strong className="font-medium">Demo mode.</strong> Add{" "}
            <code className="font-mono text-xs">GEMINI_API_KEY</code> to{" "}
            <code className="font-mono text-xs">.env.local</code> to get real
            replies from Gemini.
          </p>
        </div>
      )}

      {/* Title row and the voice panel */}
      <div className={`${COLUMN} shrink-0 pt-5`}>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-[-0.02em] text-ink">
              {settings.customTopic.trim() || activeTopic.title}
            </h1>
            <p className="mt-1 truncate text-sm text-muted">
              {settings.jlptLevel} ·{" "}
              <span className="font-jp">
                {settings.register === "casual" ? "タメ口" : "敬語"}
              </span>{" "}
              {settings.register === "casual" ? "Casual" : "Formal"} · {activePreset.name}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetConversation}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-control px-4 text-sm font-medium text-ink transition-[background-color,transform] hover:bg-surface active:translate-y-px sm:h-9"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">New conversation</span>
            <span className="sr-only sm:hidden">New conversation</span>
          </button>
        </div>

        {/* Voice panel: the orb, what it is doing, and the one main control */}
        <section
          aria-label="Voice"
          className="flex flex-col items-center gap-3 rounded-[20px] bg-surface px-4 py-4 sm:flex-row sm:gap-6 sm:px-6"
        >
          <JarvisOrb
            state={orbState}
            mood={currentMood}
            getInputLevel={voiceIn.getInputLevel}
            getOutputLevel={voiceOut.getOutputLevel}
            onClick={handleOrbClick}
            size={120}
          />

          <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
            <p className="flex items-center gap-2 text-sm text-muted" aria-live="polite">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  orbState === "listening"
                    ? "bg-ink"
                    : orbState === "speaking"
                      ? "bg-accent"
                      : orbState === "thinking"
                        ? "bg-faint"
                        : "bg-control"
                }`}
              />
              {statusText}
            </p>

            {voiceIn.interimTranscript && (
              <p className="max-w-xl rounded-2xl bg-raised px-4 py-2 font-jp text-[15px] text-ink">
                {voiceIn.interimTranscript}
              </p>
            )}

            {(voiceIn.error || apiError) && (
              <p className="inline-flex items-center gap-2 rounded-full bg-negative-bg px-3 py-1.5 text-[13px] text-negative">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span>{voiceIn.error || apiError}</span>
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
            {voiceOut.isSpeaking && (
              <button
                type="button"
                onClick={voiceOut.stop}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-control px-4 text-sm font-medium text-ink transition-colors hover:bg-raised active:translate-y-px"
              >
                <Square className="h-3 w-3 fill-current" />
                Interrupt
              </button>
            )}

            {settings.inputMode === "jarvis" ? (
              <button
                type="button"
                onClick={() => {
                  markVoiceStarted();
                  voiceIn.toggleJarvis();
                }}
                className={`inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-medium transition-[background-color,transform] active:translate-y-px ${
                  voiceIn.jarvisArmed
                    ? "bg-raised text-ink hover:bg-control"
                    : "bg-ink text-ground hover:bg-white"
                }`}
              >
                {voiceIn.jarvisArmed ? (
                  <span className="h-2 w-2 rounded-full bg-ink" />
                ) : (
                  <Radio className="h-4 w-4" strokeWidth={1.5} />
                )}
                {voiceIn.jarvisArmed ? "Stop hands-free" : "Start hands-free"}
              </button>
            ) : (
              <button
                type="button"
                onMouseDown={() => {
                  markVoiceStarted();
                  voiceOut.stop();
                  voiceIn.startManualCapture();
                }}
                onMouseUp={() => voiceIn.stopManualCapture()}
                onMouseLeave={() => {
                  if (voiceIn.isListening) voiceIn.stopManualCapture();
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  markVoiceStarted();
                  voiceOut.stop();
                  voiceIn.startManualCapture();
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  voiceIn.stopManualCapture();
                }}
                className={`inline-flex h-10 select-none items-center gap-2 rounded-full px-5 text-sm font-medium transition-[background-color,transform] active:translate-y-px ${
                  voiceIn.isListening
                    ? "bg-raised text-ink"
                    : "bg-ink text-ground hover:bg-white"
                }`}
              >
                {settings.inputMode === "audio" ? (
                  <AudioLines className="h-4 w-4" strokeWidth={1.5} />
                ) : voiceIn.isListening ? (
                  <Mic className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <MicOff className="h-4 w-4" strokeWidth={1.5} />
                )}
                {voiceIn.isListening
                  ? "Release to send"
                  : settings.inputMode === "audio"
                    ? "Hold to record"
                    : "Hold to talk (Space)"}
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Conversation: ChottoBot's latest line leads, set large; earlier turns step down */}
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className={`${COLUMN} space-y-5 py-6`}>
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            const showEn = Boolean(revealedTranslations[msg.id]);
            const isLatest = msg.id === latestAssistant?.id;

            if (isUser) {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[min(82%,680px)] rounded-[20px] rounded-tr-md bg-raised px-4 py-3 text-[15px] text-ink">
                    <p className="font-jp leading-relaxed">{msg.plainText}</p>
                    {msg.inputAudioUsed && (
                      <p className="mt-1 flex items-center gap-1.5 text-[13px] text-faint">
                        <AudioLines className="h-3 w-3" strokeWidth={1.5} />
                        Checked from your audio
                      </p>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="space-y-3">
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

                <article
                  className={`rounded-[20px] rounded-tl-md bg-surface ${
                    isLatest ? "px-6 py-5" : "px-5 py-4"
                  }`}
                >
                  <header className="mb-1 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <ChottoMark className="h-4 w-4" />
                      <span className="text-[13px] font-medium text-muted">ChottoBot</span>
                      {msg.isDemo && (
                        <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] text-muted">
                          Demo
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => voiceOut.speakSingle(msg.plainText, "ja")}
                        className="grid h-8 w-8 place-items-center rounded-full text-faint transition-colors hover:bg-raised hover:text-ink"
                        title="Play again"
                        aria-label="Play again"
                      >
                        <Volume2 className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => voiceOut.speakSingle(msg.plainText, "ja", 0.75)}
                        className="grid h-8 w-8 place-items-center rounded-full text-faint transition-colors hover:bg-raised hover:text-ink"
                        title="Play slowly (0.75x)"
                        aria-label="Play slowly"
                      >
                        <Gauge className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                      {msg.englishTranslation && (
                        <button
                          type="button"
                          aria-pressed={showEn}
                          onClick={() =>
                            setRevealedTranslations((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors ${
                            showEn
                              ? "bg-raised text-ink"
                              : "text-faint hover:bg-raised hover:text-ink"
                          }`}
                        >
                          <Languages className="h-4 w-4" strokeWidth={1.5} />
                          {showEn ? "Hide English" : "Translate"}
                        </button>
                      )}
                    </div>
                  </header>

                  <div className={isLatest ? "text-2xl text-ink" : "text-lg text-muted"}>
                    <FuriganaText
                      segments={msg.segments}
                      fallbackText={msg.plainText}
                      showFurigana={settings.showFurigana}
                    />
                  </div>

                  {settings.showRomaji && msg.romaji && (
                    <p className="mt-1.5 tabular-nums text-[13px] text-faint">{msg.romaji}</p>
                  )}

                  {msg.slangNotes && msg.slangNotes.length > 0 && (
                    <ul className="mt-3 flex flex-col gap-1.5" aria-label="Slang in this turn">
                      {msg.slangNotes.map((n) => (
                        <li
                          key={n.term}
                          className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-xl bg-raised px-3 py-2 text-[13px]"
                        >
                          <span className="font-jp text-[15px] font-medium text-ink" lang="ja">
                            {n.term}
                          </span>
                          {n.reading && (
                            <span className="font-jp text-accent" lang="ja">
                              {n.reading}
                            </span>
                          )}
                          <span
                            className={`rounded-full px-1.5 text-[12px] ${
                              n.tone === "rude" ? "bg-negative-bg text-negative" : "bg-control/60 text-muted"
                            }`}
                          >
                            {n.tone === "net" ? "net slang" : n.tone === "rude" ? "strong" : "slang"}
                          </span>
                          <span className="text-muted">{n.meaningEn}</span>
                          {n.standard && (
                            <span className="text-faint">
                              Standard: <span className="font-jp text-muted" lang="ja">{n.standard}</span>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {showEn && msg.englishTranslation && (
                    <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
                      {msg.englishTranslation}
                    </p>
                  )}
                </article>

                {isLatest &&
                  msg.suggestedReplies &&
                  msg.suggestedReplies.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {msg.suggestedReplies.map((reply, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={isThinking}
                          onClick={() => handleSendTurn({ transcript: reply.plain })}
                          className="rounded-2xl border border-control px-3.5 py-2 text-left transition-[background-color,transform] hover:-translate-y-px hover:bg-surface active:translate-y-0 disabled:opacity-50"
                        >
                          <span className="block text-sm text-ink">
                            <FuriganaText
                              segments={reply.segments}
                              fallbackText={reply.plain}
                              showFurigana={settings.showFurigana}
                            />
                          </span>
                          <span className="block text-[13px] text-faint">{reply.english}</span>
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            );
          })}

          {isThinking && (
            <p className="flex items-center gap-2 text-[13px] text-faint" aria-live="polite">
              <span className="h-2 w-2 rounded-full bg-faint" />
              ChottoBot is reading your Japanese…
            </p>
          )}

          <div ref={chatEndRef} />
        </div>
      </main>

      {/* Composer */}
      <footer className="shrink-0 border-t border-line">
        <form onSubmit={handleFormSubmit} className={`${COLUMN} flex items-center gap-2 py-3`}>
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder='Type in Japanese, or ask "How do you say X?"'
            aria-label="Message to ChottoBot"
            className="h-11 min-w-0 flex-1 rounded-full border border-control bg-surface px-5 text-[15px] text-ink placeholder-faint focus:border-ink focus:outline-none"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isThinking}
            aria-label="Send"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-raised px-4 text-sm font-medium text-ink transition-[background-color,transform] hover:bg-control active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-4 w-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </footer>
      </div>
    </div>
  );
}
