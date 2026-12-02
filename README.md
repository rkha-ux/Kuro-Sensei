# KURO // 黒 — Jarvis-Inspired Japanese Tutor AI

A real-time, voice-interactive Japanese conversation partner with a dark-mode **cyber-zen** interface, live Furigana transcripts, JLPT N5–N1 adaptation, bilingual pronunciation & grammar coaching, and expressive anime-style TTS.

## Features

- **Bilingual Feedback Loop:** Converses naturally in Japanese, automatically detects grammar, phrasing, or pronunciation/pitch errors, briefly explains them in English (spoken + visual **Correction Card**), and seamlessly continues in Japanese.
- **Dynamic Controls:**
  - **Speech Register:** Instant toggle between **Casual (タメ口)** and **Formal (敬語 / です・ます)**.
  - **JLPT Difficulty:** Strict **N5 → N1** adaptation of vocabulary, kanji, and grammar.
  - **Topics & Scenarios:** Free Talk, Daily Life, Anime & Gaming, Tech & Code, Tokyo Travel, Work & Meetings, or any custom topic.
- **Voice & Audio Architecture:**
  - **Hands-Free "Jarvis" Mode:** Continuous voice listening that automatically pauses while Kuro speaks and resumes right after.
  - **Push-to-Talk:** Hold the mic button or `Spacebar` to speak.
  - **Acoustic Audio Mode:** Records raw microphone audio and sends it directly to Gemini's multimodal audio input for genuine pronunciation & pitch accent coaching.
  - **Multi-Engine Anime TTS:** Supports **VOICEVOX** (local anime voices), **Gemini Native TTS**, **ElevenLabs**, and zero-config **Browser Web Speech** fallback, with 3 anime character presets (**Kuro Senpai**, **Haru Genki**, **Mochi Bot**) and **0.75x–1.25x** speaking speed.
- **Learning Aids:** Toggleable `<ruby>` **Furigana**, **Romaji**, per-message **English translation reveal**, slow **0.75x replay**, and a live audio-reactive **Jarvis Orb** visualizer.

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and add your Gemini API key:
   ```bash
   cp .env.example .env.local
   ```
   Edit `.env.local`:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```
   *(You can also run immediately without a key in built-in Demo Mode to preview the UI and voice loop.)*

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge (recommended for full Web Speech API + Web Audio support).

## Optional: Authentic Anime Voices with VOICEVOX

For expressive anime-style Japanese voices (Zundamon, Shikoku Metan, Kurono Takehiro):
1. Download and launch [VOICEVOX](https://voicevox.hiroshiba.jp/) locally (it listens on `http://127.0.0.1:5002` by default).
2. KURO automatically detects VOICEVOX on startup and uses it in **Auto** voice engine mode.

## Scripts

- `npm run dev` — Start local dev server
- `npm run typecheck` — Run TypeScript type checking
- `npm run build` — Build production bundle
- `npm run start` — Start production server
