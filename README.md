# ChottoBot // チョットボット

A Japanese conversation tutor you talk to out loud. ChottoBot answers in Japanese at your JLPT level, shows furigana over every reply, and when you make a mistake it explains the fix in English before carrying on.

## Features

- **Corrections in English.** When you get grammar, phrasing, or pronunciation wrong, ChottoBot shows a correction card, says the fix out loud, and then goes back to Japanese. You can ask follow-up questions about a correction without leaving the conversation.
- **Settings:**
  - **Politeness:** casual (タメ口) or formal (敬語 / です・ます).
  - **JLPT level:** N5 to N1. Vocabulary, kanji, and grammar stay within the level you pick.
  - **Topics:** Free Talk, Daily Life, Anime & Gaming, Tech & Code, Tokyo Travel, Work & Meetings, or your own.
- **Voice input:**
  - **Hands-free:** listens all the time, pauses while ChottoBot talks.
  - **Push-to-talk:** hold the mic button or `Space`.
  - **Audio:** sends your raw recording to Gemini so it can check pronunciation and pitch accent, not just the words.
- **Voice output:** VOICEVOX (local), Gemini TTS, ElevenLabs, or the browser's built-in voice as a fallback. Three voices (Chotto Senpai, Haru Genki, Mochi Bot) and speeds from 0.75x to 1.25x.
- **Reading help:** furigana, romaji, an English translation for each message, slow replay, and an orb that reacts to the audio.
- **Listening practice (聞き取り)** at `/app/listen`: ChottoBot invents an original anime or drama character and voices one line. You write down what you heard, in kana or kanji, and get an accuracy score (0-100, measured sound by sound), a colour-coded comparison, and notes on each mistake: the sound you misheard, the verb and its form (dictionary → used form), the grammar pattern or particle. Your average, best score and streak are kept in the browser. Lines are always new and never quoted from real shows.

## Quick start

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and add your Gemini API key:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```
   Without a key the app runs in demo mode, so you can still try the UI and voice loop.

3. Start the dev server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge. Other browsers may not support speech recognition.

## Optional: VOICEVOX voices

For anime-style Japanese voices (Zundamon, Shikoku Metan, Kurono Takehiro):
1. Download and run [VOICEVOX](https://voicevox.hiroshiba.jp/). ChottoBot expects it at `http://127.0.0.1:5002` (change `VOICEVOX_URL` in `.env.local` if yours differs).
2. ChottoBot picks it up on startup and uses it when the voice engine is set to **Auto**.

## Scripts

- `npm run dev` — start the dev server
- `npm run typecheck` — run TypeScript checks
- `npm run build` — build for production
- `npm run start` — start the production server
