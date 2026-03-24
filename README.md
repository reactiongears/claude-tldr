# Claude TLDR

A desktop app to paste transcripts, website URLs, or YouTube links and chat with Claude about them.

## Features

- **YouTube videos** — automatically fetches transcript and video title/thumbnail
- **Website URLs** — extracts readable content from any webpage
- **Pasted text** — paste any transcript or document directly
- **Chat** — multi-turn conversation with Claude about your content
- **History** — sidebar with past conversations, resume anytime
- **Markdown** — Claude responses render with proper formatting

## Authentication

Two options (choose one):

### Option 1: Claude Subscription (CLI)

Uses your existing Claude subscription — no API key needed.

```bash
npm install -g @anthropic-ai/claude-code
```

### Option 2: Anthropic API Key

Enter your API key in the app settings. Get one at [console.anthropic.com](https://console.anthropic.com).

## Prerequisites

For YouTube transcript support:

```bash
pip3 install youtube-transcript-api
```

## Development

```bash
npm install
npm start
```

## Build

```bash
npm run build
```

Outputs a macOS `.dmg` to `dist/`.
