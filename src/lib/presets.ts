import type {
  JlptLevel,
  TopicScenario,
  TutorSettings,
  VoicePreset,
  VoicePresetId,
} from "./types";

export const VOICE_PRESETS: Record<VoicePresetId, VoicePreset> = {
  senpai: {
    id: "senpai",
    name: "Kuro Senpai",
    jpName: "クロ先輩",
    role: "Calm / Cool Mentor",
    description:
      "Composed, sharp, and encouraging — Jarvis precision with calm anime senpai warmth.",
    voicevoxSpeakerId: 11, // 玄野武宏 (Kurono Takehiro - normal)
    voicevoxPitchScale: -0.02,
    voicevoxIntonationScale: 1.05,
    geminiVoiceName: "Kore",
    elevenlabsDefaultVoiceId: "pNInz6obpgDQGcFmaJgB",
    browserPitch: 0.94,
    browserRateOffset: 0,
    personaFlavor:
      "Calm, composed, subtly witty senpai who speaks clearly and gives crisp, reassuring feedback.",
  },
  genki: {
    id: "genki",
    name: "Haru Genki",
    jpName: "ハル（元気）",
    role: "Energetic / Upbeat",
    description:
      "High-energy anime training partner who celebrates every breakthrough.",
    voicevoxSpeakerId: 2, // 四国めたん (Shikoku Metan - normal)
    voicevoxPitchScale: 0.04,
    voicevoxIntonationScale: 1.25,
    geminiVoiceName: "Puck",
    elevenlabsDefaultVoiceId: "EXAVITQu4vr4xnSDxMaL",
    browserPitch: 1.15,
    browserRateOffset: 0.04,
    personaFlavor:
      "Bright, enthusiastic, upbeat training partner who keeps the pace lively and celebrates progress.",
  },
  mascot: {
    id: "mascot",
    name: "Mochi Bot",
    jpName: "モチ（マスコット）",
    role: "Cheerful Mascot",
    description:
      "Playful, expressive companion voice — great for relaxed daily drills.",
    voicevoxSpeakerId: 3, // ずんだもん (Zundamon - normal)
    voicevoxPitchScale: 0.08,
    voicevoxIntonationScale: 1.35,
    geminiVoiceName: "Aoede",
    elevenlabsDefaultVoiceId: "21m00Tcm4TlvDq8ikWAM",
    browserPitch: 1.28,
    browserRateOffset: 0.02,
    personaFlavor:
      "Cheerful, playful, friendly mascot who makes grammar feel effortless and fun.",
  },
};

export const JLPT_GUIDELINES: Record<
  JlptLevel,
  {
    label: string;
    shortDesc: string;
    promptRule: string;
  }
> = {
  N5: {
    label: "N5",
    shortDesc: "Beginner · Basic kanji & core patterns",
    promptRule:
      "STRICT JLPT N5: Use only basic everyday vocabulary (~800 words), simple sentence structures (は/が/を/に/で, て-form, たい, basic past/present), and only very common N5 kanji (日, 本, 人, 食, 行, 見, 好, etc.). Keep responses short (1–2 simple sentences).",
  },
  N4: {
    label: "N4",
    shortDesc: "Elementary · Everyday conversation",
    promptRule:
      "STRICT JLPT N4: Use elementary vocabulary (~1,500 words) and N4 grammar (〜てみる, 〜ことができる, 〜つもり, 〜と思う, potential/volitional forms). Use N5–N4 kanji with clear furigana. Keep responses 2–3 natural sentences.",
  },
  N3: {
    label: "N3",
    shortDesc: "Intermediate · Natural daily topics",
    promptRule:
      "STRICT JLPT N3: Use natural intermediate vocabulary (~3,700 words) and N3 grammar (〜わけ, 〜うちに, 〜にとって, 〜ようにする, 〜らしい, passive/causative). Use standard everyday kanji.",
  },
  N2: {
    label: "N2",
    shortDesc: "Upper-Int · Fluid nuance & work",
    promptRule:
      "STRICT JLPT N2: Use rich upper-intermediate vocabulary (~6,000 words), idiomatic expressions, nuanced connectors (〜にあたって, 〜を踏まえて, 〜ざるを得ない, 〜ものの), and natural native pacing.",
  },
  N1: {
    label: "N1",
    shortDesc: "Advanced · Native idioms & rhetoric",
    promptRule:
      "STRICT JLPT N1: Speak with full native sophistication, nuanced idioms, yojijukugo when fitting, subtle pragmatic particles, and complex syntax appropriate for educated native adults.",
  },
};

export const TOPIC_SCENARIOS: TopicScenario[] = [
  {
    id: "free-talk",
    title: "Free Talk",
    jpTitle: "フリートーク",
    description: "Open conversation on anything on your mind.",
    scenarioPrompt:
      "Open-ended free conversation. Follow the user's lead naturally and ask engaging follow-up questions.",
    greetingCasual: {
      plain: "やあ！クロだよ。今日はどんなこと話そうか？",
      segments: [
        { text: "やあ！クロだよ。" },
        { text: "今日", reading: "きょう" },
        { text: "はどんなこと" },
        { text: "話", reading: "はな" },
        { text: "そうか？" },
      ],
      romaji: "Yaa! Kuro da yo. Kyou wa donna koto hanasou ka?",
      english: "Hey! I'm Kuro. What should we talk about today?",
    },
    greetingFormal: {
      plain: "こんにちは、クロです。今日はどのようなお話をしましょうか？",
      segments: [
        { text: "こんにちは、クロです。" },
        { text: "今日", reading: "きょう" },
        { text: "はどのようなお" },
        { text: "話", reading: "はなし" },
        { text: "をしましょうか？" },
      ],
      romaji: "Konnichiwa, Kuro desu. Kyou wa dono you na ohanashi o shimashou ka?",
      english: "Hello, I'm Kuro. What would you like to talk about today?",
    },
  },
  {
    id: "daily-life",
    title: "Daily Life",
    jpTitle: "日常会話",
    description: "Morning routines, food, weekend plans, and habits.",
    scenarioPrompt:
      "Casual everyday life conversation: meals, weather, weekend plans, hobbies, and daily routines.",
    greetingCasual: {
      plain: "お疲れ！今日、何か美味しいもの食べた？",
      segments: [
        { text: "お" },
        { text: "疲", reading: "つか" },
        { text: "れ！" },
        { text: "今日", reading: "きょう" },
        { text: "、" },
        { text: "何", reading: "なに" },
        { text: "か" },
        { text: "美味", reading: "おい" },
        { text: "しいもの" },
        { text: "食", reading: "た" },
        { text: "べた？" },
      ],
      romaji: "Otsukare! Kyou, nanika oishii mono tabeta?",
      english: "Good work today! Did you eat anything delicious today?",
    },
    greetingFormal: {
      plain: "お疲れ様です！今日は何か美味しいものを召し上がりましたか？",
      segments: [
        { text: "お" },
        { text: "疲", reading: "つか" },
        { text: "れ" },
        { text: "様", reading: "さま" },
        { text: "です！" },
        { text: "今日", reading: "きょう" },
        { text: "は" },
        { text: "何", reading: "なに" },
        { text: "か" },
        { text: "美味", reading: "おい" },
        { text: "しいものを" },
        { text: "召", reading: "め" },
        { text: "し" },
        { text: "上", reading: "あ" },
        { text: "がりましたか？" },
      ],
      romaji:
        "Otsukaresama desu! Kyou wa nanika oishii mono o meshiagarimashita ka?",
      english: "Good work today! Did you have anything delicious to eat?",
    },
  },
  {
    id: "anime-games",
    title: "Anime & Gaming",
    jpTitle: "アニメ・ゲーム",
    description: "Discuss favorite shows, manga, characters, and games.",
    scenarioPrompt:
      "Discuss anime, manga, JRPGs, and gaming culture with expressive natural reactions.",
    greetingCasual: {
      plain: "最近ハマってるアニメとかゲームある？おすすめ教えてよ！",
      segments: [
        { text: "最近", reading: "さいきん" },
        { text: "ハマってるアニメとかゲームある？おすすめ" },
        { text: "教", reading: "おし" },
        { text: "えてよ！" },
      ],
      romaji: "Saikin hamatteru anime toka geemu aru? Osusume oshiete yo!",
      english:
        "Are there any anime or games you're hooked on lately? Tell me your recommendations!",
    },
    greetingFormal: {
      plain:
        "最近ハマっているアニメやゲームはありますか？ぜひおすすめを教えてください。",
      segments: [
        { text: "最近", reading: "さいきん" },
        { text: "ハマっているアニメやゲームはありますか？ぜひおすすめを" },
        { text: "教", reading: "おし" },
        { text: "えてください。" },
      ],
      romaji:
        "Saikin hamatte iru anime ya geemu wa arimasu ka? Zehi osusume o oshiete kudasai.",
      english:
        "Are there any anime or games you've been into lately? Please recommend one!",
    },
  },
  {
    id: "tech-dev",
    title: "Tech & Code",
    jpTitle: "テック・開発",
    description: "AI, software engineering, gadgets, and side projects.",
    scenarioPrompt:
      "Talk about software development, AI tools, gadgets, and engineering projects using natural Japanese tech terms.",
    greetingCasual: {
      plain: "今どんなプロジェクト作ってるの？技術スタック気になるな！",
      segments: [
        { text: "今", reading: "いま" },
        { text: "どんなプロジェクト" },
        { text: "作", reading: "つく" },
        { text: "ってるの？" },
        { text: "技術", reading: "ぎじゅつ" },
        { text: "スタック" },
        { text: "気", reading: "き" },
        { text: "になるな！" },
      ],
      romaji: "Ima donna purojekuto tsukutteru no? Gijutsu sutakku ki ni naru na!",
      english:
        "What kind of project are you building right now? I'm curious about your tech stack!",
    },
    greetingFormal: {
      plain:
        "今どのようなプロジェクトを開発されていますか？使っている技術もぜひ教えてください。",
      segments: [
        { text: "今", reading: "いま" },
        { text: "どのようなプロジェクトを" },
        { text: "開発", reading: "かいはつ" },
        { text: "されていますか？" },
        { text: "使", reading: "つか" },
        { text: "っている" },
        { text: "技術", reading: "ぎじゅつ" },
        { text: "もぜひ" },
        { text: "教", reading: "おし" },
        { text: "えてください。" },
      ],
      romaji:
        "Ima dono you na purojekuto o kaihatsu sarete imasu ka? Tsukatte iru gijutsu mo zehi oshiete kudasai.",
      english:
        "What kind of project are you developing right now? Please tell me about the tech you're using too.",
    },
  },
  {
    id: "tokyo-travel",
    title: "Tokyo Travel",
    jpTitle: "日本旅行",
    description: "Roleplay cafés, trains, hotels, and izakaya ordering.",
    scenarioPrompt:
      "Interactive travel roleplay in Japan (stations, ramen shops, cafés, convenience stores, sightseeing). Act as a friendly local or shop staff when appropriate.",
    greetingCasual: {
      plain: "東京に着いたよ！まず渋谷と浅草、どっち行きたい？",
      segments: [
        { text: "東京", reading: "とうきょう" },
        { text: "に" },
        { text: "着", reading: "つ" },
        { text: "いたよ！まず" },
        { text: "渋谷", reading: "しぶや" },
        { text: "と" },
        { text: "浅草", reading: "あさくさ" },
        { text: "、どっち" },
        { text: "行", reading: "い" },
        { text: "きたい？" },
      ],
      romaji: "Toukyou ni tsuita yo! Mazu Shibuya to Asakusa, docchi ikitai?",
      english:
        "We've arrived in Tokyo! First up, do you want to go to Shibuya or Asakusa?",
    },
    greetingFormal: {
      plain:
        "東京へようこそ！まず渋谷と浅草、どちらへ行かれたいですか？",
      segments: [
        { text: "東京", reading: "とうきょう" },
        { text: "へようこそ！まず" },
        { text: "渋谷", reading: "しぶや" },
        { text: "と" },
        { text: "浅草", reading: "あさくさ" },
        { text: "、どちらへ" },
        { text: "行", reading: "い" },
        { text: "かれたいですか？" },
      ],
      romaji:
        "Toukyou e youkoso! Mazu Shibuya to Asakusa, dochira e ikaretai desu ka?",
      english:
        "Welcome to Tokyo! First, would you prefer to visit Shibuya or Asakusa?",
    },
  },
  {
    id: "work-keigo",
    title: "Work & Meetings",
    jpTitle: "仕事・ビジネス",
    description: "Standups, interviews, client calls, and polite phrasing.",
    scenarioPrompt:
      "Workplace Japanese practice: daily standups, interviews, scheduling meetings, and natural business communication.",
    greetingCasual: {
      plain: "今週の仕事どう？忙しい？",
      segments: [
        { text: "今週", reading: "こんしゅう" },
        { text: "の" },
        { text: "仕事", reading: "しごと" },
        { text: "どう？" },
        { text: "忙", reading: "いそが" },
        { text: "しい？" },
      ],
      romaji: "Konshuu no shigoto dou? Isogashii?",
      english: "How's work going this week? Busy?",
    },
    greetingFormal: {
      plain: "本日はお時間をいただきありがとうございます。最近の業務はいかがでしょうか？",
      segments: [
        { text: "本日", reading: "ほんじつ" },
        { text: "はお" },
        { text: "時間", reading: "じかん" },
        { text: "をいただきありがとうございます。" },
        { text: "最近", reading: "さいきん" },
        { text: "の" },
        { text: "業務", reading: "ぎょうむ" },
        { text: "はいかがでしょうか？" },
      ],
      romaji:
        "Honjitsu wa ojikan o itadaki arigatou gozaimasu. Saikin no gyoumu wa ikaga deshou ka?",
      english:
        "Thank you for your time today. How has your work been going recently?",
    },
  },
];

export const DEFAULT_SETTINGS: TutorSettings = {
  register: "casual",
  jlptLevel: "N4",
  topicId: "free-talk",
  customTopic: "",
  voiceEngine: "auto",
  voicePreset: "senpai",
  speakingSpeed: 1.0,
  showFurigana: true,
  showRomaji: false,
  autoSpeak: true,
  inputMode: "jarvis",
  sttLanguage: "auto",
};
