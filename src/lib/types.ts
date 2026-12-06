export type SpeechRegister = "casual" | "formal";

export type JlptLevel = "N5" | "N4" | "N3" | "N2" | "N1";

export type VoiceEngine =
  | "auto"
  | "gemini"
  | "voicevox"
  | "elevenlabs"
  | "browser";

export type VoicePresetId = "genki" | "senpai" | "mascot";

export type InputMode = "jarvis" | "ptt" | "audio";

export type SttLanguage = "auto" | "ja-JP" | "en-US";

export type TutorMood =
  | "neutral"
  | "happy"
  | "encouraging"
  | "thinking"
  | "playful";

export interface FuriganaSegment {
  text: string;
  reading?: string;
}

export interface CorrectionData {
  userSaid: string;
  naturalJapanese: string;
  naturalSegments: FuriganaSegment[];
  romaji: string;
  pitchAccentTip?: string;
  explanationEn: string;
  errorType: "pronunciation" | "grammar" | "phrasing" | "translation";
}

/** A young people's / net-slang word in a turn, explained so the learner isn't left guessing */
export interface SlangNote {
  term: string;
  reading?: string;
  meaningEn: string;
  /** The neutral Japanese a textbook would use */
  standard: string;
  tone: "casual" | "net" | "rude";
}

export interface SuggestedReply {
  segments: FuriganaSegment[];
  plain: string;
  romaji: string;
  english: string;
}

export interface TutorMessage {
  id: string;
  role: "user" | "assistant";
  timestamp: number;
  plainText: string;
  segments?: FuriganaSegment[];
  romaji?: string;
  englishTranslation?: string;
  spokenFeedbackEn?: string;
  correction?: CorrectionData;
  mood?: TutorMood;
  suggestedReplies?: SuggestedReply[];
  slangNotes?: SlangNote[];
  inputAudioUsed?: boolean;
  isDemo?: boolean;
}

export interface TutorSettings {
  register: SpeechRegister;
  jlptLevel: JlptLevel;
  topicId: string;
  customTopic: string;
  voiceEngine: VoiceEngine;
  voicePreset: VoicePresetId;
  speakingSpeed: number; // 0.75 to 1.25
  showFurigana: boolean;
  showRomaji: boolean;
  autoSpeak: boolean;
  inputMode: InputMode;
  sttLanguage: SttLanguage;
}

export interface VoicePreset {
  id: VoicePresetId;
  name: string;
  jpName: string;
  role: string;
  description: string;
  voicevoxSpeakerId: number;
  voicevoxPitchScale: number;
  voicevoxIntonationScale: number;
  geminiVoiceName: string;
  elevenlabsDefaultVoiceId: string;
  browserPitch: number;
  browserRateOffset: number;
  personaFlavor: string;
}

export interface TopicScenario {
  id: string;
  title: string;
  jpTitle: string;
  description: string;
  scenarioPrompt: string;
  greetingCasual: {
    plain: string;
    segments: FuriganaSegment[];
    romaji: string;
    english: string;
  };
  greetingFormal: {
    plain: string;
    segments: FuriganaSegment[];
    romaji: string;
    english: string;
  };
}

export interface HealthStatus {
  gemini: boolean;
  voicevox: boolean;
  elevenlabs: boolean;
  model: string;
  ttsModel: string;
}

export interface TutorApiResponse {
  japaneseSegments: FuriganaSegment[];
  plainJapanese: string;
  romaji: string;
  englishTranslation: string;
  hasCorrection: boolean;
  correction?: CorrectionData;
  spokenFeedbackEn?: string;
  mood: TutorMood;
  suggestedReplies: SuggestedReply[];
  slangNotes?: SlangNote[];
  transcribedUserSpeech?: string;
  isDemo?: boolean;
}
