# Claude TLDR

> **For those who see value in YouTube content but can't stand the voice of most YouTubers.**

A sleek desktop app that lets you paste YouTube links, website URLs, or raw transcripts — then chat with Claude to extract the insights without watching a single minute of video.

<p align="center">
  <img src="assets/screenshot.png" alt="Claude TLDR" width="700" />
</p>

---

## How It Works

```
1. Paste a YouTube link, URL, or transcript
2. Claude TLDR fetches and processes the content
3. Ask questions, get summaries, extract key points
```

### YouTube Videos

Paste any YouTube link. Claude TLDR automatically pulls the transcript and video title — you never have to hit play.

```
https://youtu.be/2u93VTYvG5U
```

**Ask things like:**
- "Give me the key takeaways in bullet points"
- "What tools or products did they mention?"
- "Summarize this in 3 sentences"
- "What steps did they outline for getting started?"

### Websites

Paste any URL. The app extracts the readable content from the page.

```
https://example.com/blog/some-long-article
```

### Pasted Text

Paste a transcript, meeting notes, or any text directly. Claude generates a short title automatically.

---

## Features

| Feature | Description |
|---|---|
| **YouTube Transcripts** | Auto-fetches transcript, title, and thumbnail |
| **Website Extraction** | Pulls readable content from any URL |
| **Multi-turn Chat** | Ask follow-up questions with full context |
| **Conversation History** | Sidebar with past conversations — resume anytime |
| **Markdown Rendering** | Claude responses with proper headings, code blocks, lists |
| **Two Auth Modes** | Use your Claude subscription (CLI) or an Anthropic API key |
| **macOS App** | Builds as a native `.app` with Dock icon |

---

## Getting Started

### Prerequisites

- **Node.js** 18+
- **One of:**
  - [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) (uses your Claude subscription — no API key needed)
  - An [Anthropic API key](https://console.anthropic.com)
- **For YouTube transcripts:** Python 3 with `youtube-transcript-api`

### Install

```bash
git clone https://github.com/reactiongears/claude-tldr.git
cd claude-tldr
npm install
```

### Authentication Setup

**Option A — Claude Subscription (recommended)**

If you have a Claude Pro/Team subscription:

```bash
npm install -g @anthropic-ai/claude-code
```

No API key needed. The app uses the CLI which authenticates through your existing subscription.

**Option B — API Key**

Get your key from [console.anthropic.com](https://console.anthropic.com) and enter it in the app's settings screen.

### YouTube Support

```bash
pip3 install youtube-transcript-api
```

### Run

```bash
npm start
```

---

## Build as macOS App

```bash
npm run build
```

Outputs `Claude TLDR-1.0.0-arm64.dmg` to `dist/`. Open the DMG, drag to Applications, and add to your Dock.

---

## Architecture

```
claude-tldr/
├── main.js          # Electron main process — IPC handlers, Claude integration, history
├── preload.js       # Bridge between main and renderer (markdown rendering)
├── renderer/
│   ├── index.html   # App layout — setup screen, sidebar, input/chat panels
│   ├── style.css    # Dark theme UI
│   └── app.js       # Frontend logic — routing, history, chat
├── scripts/
│   └── afterPack.js # Build hook for macOS code signing
└── build/
    ├── icon.svg     # App icon source
    └── icon.icns    # macOS app icon
```

### How Claude is Called

**CLI Mode:** Spawns `claude -p - --output-format json --model sonnet` as a subprocess, sends the prompt via stdin, reads the response from stdout. Authentication is handled by the CLI using your existing Claude subscription.

**API Mode:** Makes direct HTTP requests to `https://api.anthropic.com/v1/messages` with your API key. Supports proper multi-turn conversations with system prompts.

---

## Example Conversations

**You:** *pastes a 45-minute tech review YouTube link*

**Claude TLDR:**
> Content loaded! I've read through this video transcript (18,432 characters). Ask me anything about it.

**You:** What's their verdict — is it worth buying?

**Claude TLDR:**
> The reviewer recommends it for power users but not casual consumers. Their main concerns were:
> 1. Battery life drops significantly under heavy workloads
> 2. The base model lacks sufficient RAM for their use case
> 3. Price-to-performance ratio doesn't justify upgrading from last year's model
>
> They specifically said "wait for the second generation" unless you need the new chip architecture for ML workloads.

---

**You:** *pastes a conference talk transcript*

**You:** Extract all the actionable advice from this talk

**Claude TLDR:**
> Here are the actionable takeaways:
>
> ### Career Growth
> - Contribute to open source projects in your target domain
> - Write about what you learn — "the best way to learn is to teach"
>
> ### Technical
> - Start with integration tests, not unit tests, for new projects
> - Use feature flags for all production deployments
> ...

---

## Tech Stack

- **Electron** — cross-platform desktop app
- **Claude** — via CLI (subscription) or API (key)
- **marked** — markdown rendering in chat
- **youtube-transcript-api** (Python) — YouTube transcript extraction

---

## License

MIT
