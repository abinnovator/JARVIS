# JARVIS Teaching Assistant

JARVIS is a secure Electron desktop teaching assistant with text chat, Groq voice transcription, optional Vapi live voice, grounded quiz creation and interactive SVG diagrams.

## Requirements

- macOS, Windows or Linux
- Node.js 20 or newer
- A Groq API key for text, quiz and voice transcription features

## Setup

```bash
cd jarvis
npm install
cp .env.example .env
npm run dev
```

You can configure providers from the app's **Settings** screen instead of using environment variables. Runtime secrets are stored in the Electron user-data directory using operating-system encryption when available.

`.env.example` lists supported placeholders only:

- `GROQ_API_KEY`
- `GROQ_CHAT_MODEL` (default: `llama-3.3-70b-versatile`)
- `GROQ_WHISPER_MODEL` (default: `whisper-large-v3-turbo`)
- `VAPI_PUBLIC_KEY`
- `VAPI_ASSISTANT_ID`

Model IDs are configurable in Settings because provider model availability may change. Groq chat and audio endpoints are called directly from the Electron main process; API keys never enter renderer code.

## Groq setup

Create a Groq API key in the Groq console and add it in Settings or `.env`. Text chat uses the Chat Completions-compatible API. Voice recording uses the Groq audio transcription endpoint with Whisper.

## Optional Vapi setup

JARVIS can use Vapi for live browser voice when both:

- `VAPI_PUBLIC_KEY`
- `VAPI_ASSISTANT_ID`

are configured. The Vapi public key is not a secret, and JARVIS does not require or store a private Vapi key. With Vapi absent, Groq recording and transcription remain available.

## Try the features

1. **Ask JARVIS:** enter a question and press Enter or send.
2. **Voice:** press the microphone orb or plus button, allow microphone access, record, stop, review the transcript and send it.
3. **Quiz:** ask “Create a quiz from this lesson: [paste lesson text]”. JARVIS opens a quiz and generates questions automatically. You can also choose **Create a quiz** below the chat composer to configure grade, difficulty and question count. Submit to reveal the answer key and explanations.
4. **Diagram:** choose **Create a diagram** below the chat composer, enter lesson text and explore the diagram by selecting nodes. Use plus/minus or the mouse wheel to zoom.

## Privacy and limitations

Text prompts and lesson text are sent to Groq when an action is run. Recorded audio is sent to Groq transcription or live audio is sent to Vapi if live Vapi is configured. JARVIS does not collect student names or analytics.

The app needs an internet connection and valid provider credentials for AI operations. Browser speech synthesis is used for optional text-to-speech; it depends on the operating system. Voice live behavior depends on Vapi assistant configuration. The app does not upload or accept images.

## Build

```bash
npm run build
npm start
npm run package
```

Electron loads the built `dist` files for `npm start` and the Vite development server for `npm run dev`.

## Windows release

Tag a version as `vX.Y.Z` and push it to GitHub. The Windows Release workflow builds an x64 NSIS installer on a Windows runner and publishes it as a GitHub Release asset. The installer lets users select an install directory and creates Start Menu and desktop shortcuts.

To package locally on Windows:

```bash
npm ci
npm run package:win
```

The installer is written to `release/`. Windows builds are unsigned; Windows SmartScreen may show a publisher warning.
