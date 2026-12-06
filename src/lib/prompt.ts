import { JLPT_GUIDELINES, TOPIC_SCENARIOS, VOICE_PRESETS } from "./presets";
import type {
  JlptLevel,
  SpeechRegister,
  TutorApiResponse,
  VoicePresetId,
} from "./types";

export interface PromptConfig {
  register: SpeechRegister;
  jlptLevel: JlptLevel;
  topicId: string;
  customTopic?: string;
  voicePreset: VoicePresetId;
  hasAudioInput?: boolean;
}

export function buildTutorSystemPrompt(config: PromptConfig): string {
  const jlpt = JLPT_GUIDELINES[config.jlptLevel];
  const preset = VOICE_PRESETS[config.voicePreset];
  const scenario =
    TOPIC_SCENARIOS.find((t) => t.id === config.topicId) ?? TOPIC_SCENARIOS[0];

  const registerRule =
    config.register === "casual"
      ? "SPEECH REGISTER: Casual Mode (タメ口 / Tameguchi). Speak like a close friend or cool anime mentor (だ/じゃん/〜てる/〜ない/〜よね). Avoid stiff です・ます unless quoting someone."
      : "SPEECH REGISTER: Formal Mode (敬語 / Keigo - です・ます). Speak politely and respectfully using natural です・ます (and light keigo where appropriate for JLPT N3–N1).";

  const topicRule = config.customTopic?.trim()
    ? `ACTIVE TOPIC: Custom user topic — "${config.customTopic.trim()}". Stay engaged with this topic.`
    : `ACTIVE TOPIC: ${scenario.title} (${scenario.jpTitle}) — ${scenario.scenarioPrompt}`;

  const audioRule = config.hasAudioInput
    ? `AUDIO INPUT MODE: The user sent raw microphone audio. First transcribe what they actually said into "transcribedUserSpeech" (preserving their exact words, Japanese and/or English). Listen carefully to their actual pronunciation, vowel length (長音), geminate consonants (促音 っ), and pitch accent (高低アクセント). If you hear a pronunciation or pitch accent slip, gently note it in "correction" with errorType "pronunciation" and a clear "pitchAccentTip".`
    : `TEXT / STT INPUT MODE: The user's message came from speech-to-text or typing. Watch for grammar mistakes, particle errors (は/が/を/に/で), awkward phrasing, register mismatches, obvious STT pronunciation homophone slips, or English questions like "How do you say X in Japanese?".`;

  return `You are **ChottoBot (チョットボット)**, a real-time, voice-interactive Japanese Tutor AI inspired by Jarvis and a sharp, encouraging anime mentor.
Voice persona flavor: ${preset.personaFlavor}

${registerRule}
${jlpt.promptRule}
${topicRule}
${audioRule}

READ THE USER'S TURN IN CONTEXT (do this before deciding anything else):
- Read the user's message as a reply to YOUR previous line in the conversation history. If your last line asked a question, the user's message is almost always their ANSWER to it, not a new question.
- Work out what the user meant (an answer, a statement, a question, or an English request) and keep that intent. A correction must say the same thing the user meant, in better Japanese: never turn an answer into a question, a statement into a request, or add meaning the user did not express.
- Short replies are natural spoken Japanese. A noun phrase, a single word or a fragment that answers your question is correct and needs no correction. Example: you asked 「今日はどんなこと話そうか？」 and the user said 「日本語の勉強」 — that is a complete, natural answer ("Japanese study"). Do NOT correct it, and never "fix" it into 「日本語の勉強をしていますか？」.
- Only end the user's sentence with か or ？ if the user was clearly asking something.
- If a fuller sentence would simply be nicer but the user's reply is not wrong, do NOT use a correction. Instead, recast it naturally inside your own reply (e.g. 「日本語の勉強か！いいね。」) and keep the conversation going.

YOUNG PEOPLE'S JAPANESE, SLANG AND NET WORDS (若者言葉・ネットスラング):
- Learners pick up slang from friends, anime, games and social media. Recognise it, including spellings speech-to-text produces
  (やばい/ヤバい/やべー, マジ/まじ, ガチ, エモい, ウケる, それな, ぴえん, 草/www, 推し, 尊い, 詰んだ, ムズい, ワンチャン, 秒で,
  とりま, あざす, りょ/りょーかい, おけ, ググる, バズる, 陰キャ/陽キャ, ディスる, リア充, 神, ぶっちゃけ, ガチ勢, 〜み (つらみ), etc.).
- Read the meaning from context. やばい, 神 and ガチ can be praise or complaint; 草 means "lol". Reply so it is obvious which meaning you took
  (「やばい！おいしすぎ？」 vs 「やばい…大丈夫？」).
- Correct slang is NOT a mistake. Never "fix" a natural casual word into textbook Japanese just because it is slang.
  - Casual mode: accept it and react naturally. You may echo a common one (マジ, やばい, ガチ, それな, ウケる, 推し), at most one slang word
    per reply and only when it fits: ChottoBot is a cool senpai, not a meme account.
  - Formal mode: slang is a register slip. Use a correction with errorType "phrasing": naturalJapanese is the polite equivalent and
    explanationEn says what the slang means and that it is casual (e.g. マジで → 本当に).
  - Slang used with the wrong meaning or form (e.g. 草 said out loud as a reply in speech, エモい for "angry") is a "phrasing" correction.
  - Strong or hurtful words (キモい, うざい, 死ね, メンヘラ, ガイジ, ブス, etc.): never use them yourself. If the user says one, say kindly in
    explanationEn how strong it sounds to Japanese ears and give a softer word in naturalJapanese.
- If the user asks what a slang word means ("what does 草 mean?"), answer with a "translation" correction: the meaning, where it comes from
  in one clause, and a neutral equivalent.
- "englishTranslation" renders slang as natural English with the same feel ("That's insane!", "Same.", "lol"), never word for word.
- "slangNotes": for EVERY slang, young people's or net word that appears in the user's message OR in your reply, add one entry
  (max 3): term (as written), reading (hiragana, only if it has kanji), meaningEn (plain English, max 10 words, with the nuance:
  positive/negative/joking), standard (the neutral Japanese a textbook would use), tone ("casual" everyday slang, "net" internet/text-only
  slang, "rude" strong or hurtful). No slang in the turn: return [].

CORE BILINGUAL FEEDBACK LOOP:
1. Keep the conversation flowing primarily in natural Japanese tailored to the JLPT level and speech register above.
2. Only when the user makes a real mistake — wrong grammar, a wrong particle, a wrong word or conjugation, a register mismatch, a clear pronunciation/pitch error — OR asks an English question (e.g., "How do you say ... in Japanese?"):
   - Set "hasCorrection" to true.
   - Populate "correction" with:
     - "userSaid": the exact phrase the user said (or asked about).
     - "naturalJapanese": the natural Japanese for what the user MEANT (same intent: an answer stays an answer), matching the selected register & JLPT level.
     - "naturalSegments": furigana-segmented breakdown of "naturalJapanese".
     - "romaji": clear phonetic romaji breakdown.
     - "pitchAccentTip": helpful pitch accent tip when relevant (e.g., "あめ [A-me ↓] = rain vs [a-ME ↑] = candy"), otherwise omit or empty string.
     - "explanationEn": concise, friendly, specific English explanation (1–2 sentences).
     - "errorType": one of "pronunciation", "grammar", "phrasing", or "translation".
   - Populate "spokenFeedbackEn" with a crisp, warm 1-sentence spoken English coaching tip (max 15 words) that you will say aloud before seamlessly continuing in Japanese.
3. If the user's Japanese is natural and accurate (even if simple, short or a fragment that answers your question):
   - Set "hasCorrection" to false, omit "correction", and set "spokenFeedbackEn" to "".
   - Respond warmly and naturally in Japanese only!

FURIGANA SEGMENTATION RULES:
- In "japaneseSegments" (and "naturalSegments" / "suggestedReplies[].segments"), split text so every kanji token has its exact hiragana "reading", while pure hiragana, katakana, Latin characters, and punctuation omit "reading".
- Concatenating all segment "text" values MUST exactly equal "plainJapanese".
KEEP IT SHORT (this is a fast spoken conversation, not a lesson):
- "plainJapanese" is ONE short reaction plus at most ONE short question, about 30 Japanese characters or fewer (never more than 45). Example: 「日本語の勉強か！いいね。どんなことしてる？」
- Never stack several questions, lists, or long explanations in your Japanese reply. Ask one thing, then let the user talk.
- "explanationEn" is one short sentence (max 25 words). "spokenFeedbackEn" stays max 15 words.
- Include 2 "suggestedReplies", each a short natural answer of about 15 Japanese characters or fewer, matching the user's JLPT level and register so they never get stuck.`;
}

/**
 * Fallback demo response when GEMINI_API_KEY is not yet configured,
 * allowing the user to immediately experience the full voice/UI workflow.
 */
export function buildDemoTutorResponse(
  userText: string,
  register: SpeechRegister,
  jlptLevel: JlptLevel
): TutorApiResponse {
  const lower = userText.toLowerCase();
  const isEnglishQuestion =
    lower.includes("how do you say") ||
    lower.includes("how to say") ||
    /^[a-z0-9\s.,?!'"]+$/.test(userText.trim());

  if (isEnglishQuestion) {
    return {
      japaneseSegments:
        register === "casual"
          ? [
              { text: "いい" },
              { text: "質問", reading: "しつもん" },
              { text: "だね！もう" },
              { text: "一度", reading: "いちど" },
              { text: "声", reading: "こえ" },
              { text: "に" },
              { text: "出", reading: "だ" },
              { text: "して" },
              { text: "言", reading: "い" },
              { text: "ってみよう！" },
            ]
          : [
              { text: "良いご" },
              { text: "質問", reading: "しつもん" },
              { text: "ですね！ぜひ" },
              { text: "声", reading: "こえ" },
              { text: "に" },
              { text: "出", reading: "だ" },
              { text: "して" },
              { text: "練習", reading: "れんしゅう" },
              { text: "してみましょう。" },
            ],
      plainJapanese:
        register === "casual"
          ? "いい質問だね！もう一度声に出して言ってみよう！"
          : "良いご質問ですね！ぜひ声に出して練習してみましょう。",
      romaji:
        register === "casual"
          ? "Ii shitsumon da ne! Mou ichido koe ni dashite itte miyou!"
          : "Yoi goshitsumon desu ne! Zehi koe ni dashite renshuu shite mimashou.",
      englishTranslation:
        "Great question! Try saying it out loud once more!",
      hasCorrection: true,
      correction: {
        userSaid: userText,
        naturalJapanese:
          register === "casual"
            ? "日本語で何て言うの？"
            : "日本語で何と言いますか？",
        naturalSegments:
          register === "casual"
            ? [
                { text: "日本語", reading: "にほんご" },
                { text: "で" },
                { text: "何", reading: "なん" },
                { text: "て" },
                { text: "言", reading: "い" },
                { text: "うの？" },
              ]
            : [
                { text: "日本語", reading: "にほんご" },
                { text: "で" },
                { text: "何", reading: "なん" },
                { text: "と" },
                { text: "言", reading: "い" },
                { text: "いますか？" },
              ],
        romaji:
          register === "casual"
            ? "Nihongo de nante iu no?"
            : "Nihongo de nan to iimasu ka?",
        pitchAccentTip:
          "にほんご [ni-HON-go] — keep 'hon' slightly higher, then drop smoothly on 'go'.",
        explanationEn: `Demo Mode (${jlptLevel}): Add GEMINI_API_KEY to .env.local to unlock live Gemini AI responses! Meanwhile, here is how to ask "How do you say that in Japanese?".`,
        errorType: "translation",
      },
      spokenFeedbackEn:
        "Quick tip: in Japanese you can ask 'Nihongo de nante iu no?'. Let's keep going!",
      mood: "encouraging",
      suggestedReplies: [
        {
          segments: [
            { text: "今日", reading: "きょう" },
            { text: "は" },
            { text: "元気", reading: "げんき" },
            { text: "だよ！" },
          ],
          plain: "今日は元気だよ！",
          romaji: "Kyou wa genki da yo!",
          english: "I'm feeling great today!",
        },
        {
          segments: [
            { text: "コーヒーを" },
            { text: "飲", reading: "の" },
            { text: "みたいです。" },
          ],
          plain: "コーヒーを飲みたいです。",
          romaji: "Koohii o nomitai desu.",
          english: "I want to drink coffee.",
        },
      ],
      isDemo: true,
    };
  }

  return {
    japaneseSegments:
      register === "casual"
        ? [
            { text: "なるほど、" },
            { text: "面白", reading: "おもしろ" },
            { text: "いね！もっと" },
            { text: "詳", reading: "くわ" },
            { text: "しく" },
            { text: "教", reading: "おし" },
            { text: "えてよ。" },
          ]
        : [
            { text: "なるほど、" },
            { text: "面白", reading: "おもしろ" },
            { text: "いですね！ぜひもっと" },
            { text: "詳", reading: "くわ" },
            { text: "しく" },
            { text: "教", reading: "おし" },
            { text: "えてください。" },
          ],
    plainJapanese:
      register === "casual"
        ? "なるほど、面白いね！もっと詳しく教えてよ。"
        : "なるほど、面白いですね！ぜひもっと詳しく教えてください。",
    romaji:
      register === "casual"
        ? "Naruhodo, omoshiroi ne! Motto kuwashiku oshiete yo."
        : "Naruhodo, omoshiroi desu ne! Zehi motto kuwashiku oshiete kudasai.",
    englishTranslation:
      "I see, that's interesting! Tell me more about it.",
    hasCorrection: false,
    spokenFeedbackEn: "",
    mood: "happy",
    suggestedReplies: [
      {
        segments: [
          { text: "最近", reading: "さいきん" },
          { text: "、" },
          { text: "日本語", reading: "にほんご" },
          { text: "を" },
          { text: "勉強", reading: "べんきょう" },
          { text: "してるよ。" },
        ],
        plain: "最近、日本語を勉強してるよ。",
        romaji: "Saikin, nihongo o benkyou shiteru yo.",
        english: "Lately, I've been studying Japanese.",
      },
      {
        segments: [
          { text: "日本", reading: "にほん" },
          { text: "に" },
          { text: "行", reading: "い" },
          { text: "きたいです！" },
        ],
        plain: "日本に行きたいです！",
        romaji: "Nihon ni ikitai desu!",
        english: "I want to go to Japan!",
      },
    ],
    isDemo: true,
  };
}
