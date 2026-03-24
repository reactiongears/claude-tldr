const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');

// Fix PATH for packaged app — macOS GUI apps don't inherit shell PATH
function fixPath() {
  const extraPaths = [
    '/usr/local/bin',
    '/opt/homebrew/bin',
    '/usr/local/sbin',
    path.join(process.env.HOME || '', '.nvm/versions/node'),
    path.join(process.env.HOME || '', '.npm-global/bin'),
  ];
  try {
    const shellPath = execSync('/bin/zsh -lc "echo $PATH"', {
      encoding: 'utf-8',
      timeout: 3000,
    }).trim();
    if (shellPath) {
      process.env.PATH = shellPath;
      return;
    }
  } catch {}
  process.env.PATH = `${process.env.PATH}:${extraPaths.join(':')}`;
}

let mainWindow;

// --- Settings persistence (API key, mode) ---
function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(getSettingsPath(), 'utf-8'));
  } catch {
    return {};
  }
}

function writeSettings(settings) {
  fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 750,
    minWidth: 600,
    minHeight: 500,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile('renderer/index.html');

  if (process.argv.includes('--dev') || !app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error('Failed to load:', code, desc);
  });
}

// --- HTTP helper ---
async function httpGet(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
  return response.text();
}

// --- YouTube ---
async function fetchYouTubeTitle(videoId) {
  try {
    const html = await httpGet(`https://www.youtube.com/watch?v=${videoId}`);
    const match = html.match(/<title[^>]*>(.*?)<\/title>/is);
    if (match) {
      return match[1].replace(/\s*-\s*YouTube\s*$/i, '').trim();
    }
  } catch {}
  return null;
}

function fetchYouTubeTranscript(videoId) {
  return new Promise((resolve, reject) => {
    const script = `
import json, sys
from youtube_transcript_api import YouTubeTranscriptApi
try:
    ytt_api = YouTubeTranscriptApi()
    transcript = ytt_api.fetch("${videoId}")
    text = " ".join([entry.text for entry in transcript.snippets])
    print(json.dumps({"ok": True, "text": text}))
except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}))
`;
    const proc = spawn('python3', ['-c', script], {
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));

    proc.on('close', () => {
      try {
        const result = JSON.parse(stdout);
        if (result.ok) {
          resolve(result.text);
        } else {
          reject(new Error(result.error));
        }
      } catch {
        reject(
          new Error(
            stderr || 'Failed to fetch transcript. Make sure youtube-transcript-api is installed: pip3 install youtube-transcript-api'
          )
        );
      }
    });

    proc.on('error', () => {
      reject(new Error('python3 not found. Install Python 3 to use YouTube transcript fetching.'));
    });
  });
}

// --- HTML extraction ---
function extractTextFromHtml(html, url) {
  const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/is);
  const title = titleMatch
    ? titleMatch[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
    : url;

  let cleaned = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
    .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
    .replace(/<aside[^>]*>[\s\S]*?<\/aside>/gi, '')
    .replace(/<iframe[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '');

  const mainMatch = cleaned.match(
    /<(?:article|main)[^>]*>([\s\S]*?)<\/(?:article|main)>/i
  );
  const contentHtml = mainMatch ? mainMatch[1] : cleaned;

  const text = contentHtml
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  return { text, title };
}

// --- Claude integration (CLI or API key) ---
function callClaudeCli(prompt) {
  return new Promise((resolve, reject) => {
    const proc = spawn('claude', ['-p', '-', '--output-format', 'json', '--model', 'sonnet'], {
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (data) => (stdout += data.toString()));
    proc.stderr.on('data', (data) => (stderr += data.toString()));

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr || `Claude CLI exited with code ${code}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout);
        const text = parsed.result || parsed.content || parsed.text || stdout;
        resolve(typeof text === 'string' ? text : JSON.stringify(text));
      } catch {
        resolve(stdout.trim());
      }
    });

    proc.on('error', (err) => {
      if (err.code === 'ENOENT') {
        reject(new Error('Claude CLI not found. Install it with: npm install -g @anthropic-ai/claude-code'));
      } else {
        reject(err);
      }
    });

    proc.stdin.write(prompt);
    proc.stdin.end();
  });
}

async function callClaudeApi(apiKey, systemPrompt, userPrompt) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: systemPrompt || undefined,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API error ${response.status}: ${err}`);
  }

  const data = await response.json();
  return data.content[0].text;
}

async function callClaude(prompt, systemPrompt) {
  const settings = readSettings();

  if (settings.mode === 'api' && settings.apiKey) {
    return callClaudeApi(settings.apiKey, systemPrompt, prompt);
  }
  // CLI mode — system prompt gets prepended
  const fullPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
  return callClaudeCli(fullPrompt);
}

// --- IPC handlers ---

// Settings
ipcMain.handle('get-settings', async () => {
  const settings = readSettings();
  return {
    mode: settings.mode || 'cli',
    hasApiKey: !!settings.apiKey,
  };
});

ipcMain.handle('save-settings', async (_event, { mode, apiKey }) => {
  const settings = readSettings();
  settings.mode = mode;
  if (apiKey !== undefined) {
    settings.apiKey = apiKey || null;
  }
  writeSettings(settings);
  return true;
});

// Check if Claude CLI is available
ipcMain.handle('check-cli', async () => {
  return new Promise((resolve) => {
    const proc = spawn('claude', ['--version'], {
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    proc.on('close', (code) => resolve(code === 0));
    proc.on('error', () => resolve(false));
  });
});

// Detect input type and extract content
ipcMain.handle('process-input', async (_event, input) => {
  const trimmed = input.trim();

  // YouTube
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]+)/
  );
  if (ytMatch) {
    const videoId = ytMatch[1];
    const [transcript, title] = await Promise.all([
      fetchYouTubeTranscript(videoId),
      fetchYouTubeTitle(videoId),
    ]);
    return {
      type: 'youtube',
      content: transcript,
      source: trimmed,
      label: title || `YouTube video: ${videoId}`,
      thumbnail: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`,
    };
  }

  // URL
  if (/^https?:\/\//i.test(trimmed)) {
    const html = await httpGet(trimmed);
    const { text, title } = extractTextFromHtml(html, trimmed);
    if (!text || text.length < 50) {
      throw new Error('No readable content found on this page');
    }
    return { type: 'url', content: text, source: trimmed, label: title };
  }

  // Plain text — generate a title
  let label = `Pasted text (${trimmed.length.toLocaleString()} chars)`;
  try {
    const snippet = trimmed.substring(0, 2000);
    const generated = await callClaude(
      `Give this text a short title (max 6 words). Reply with ONLY the title, no quotes or punctuation around it.\n\n${snippet}`
    );
    const clean = generated.replace(/^["'\s]+|["'\s]+$/g, '').trim();
    if (clean && clean.length < 80) label = clean;
  } catch {}

  return { type: 'text', content: trimmed, source: null, label };
});

// Chat with Claude
ipcMain.handle('chat', async (_event, { context, messages }) => {
  const settings = readSettings();

  const systemPrompt = `You are a helpful assistant. The user has provided the following content for you to analyze and answer questions about. Base your answers on this content. If the answer isn't in the content, say so.

--- CONTENT START ---
${context}
--- CONTENT END ---`;

  if (settings.mode === 'api' && settings.apiKey) {
    // API mode: proper messages array
    const apiMessages = messages.map((m) => ({ role: m.role, content: m.content }));
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': settings.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        system: systemPrompt,
        messages: apiMessages,
      }),
    });
    if (!response.ok) {
      const err = await response.text();
      throw new Error(`API error ${response.status}: ${err}`);
    }
    const data = await response.json();
    return data.content[0].text;
  }

  // CLI mode
  const conversationHistory = messages
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n\n');
  return callClaudeCli(`${systemPrompt}\n\n${conversationHistory}`);
});

// --- History persistence ---
function getHistoryPath() {
  return path.join(app.getPath('userData'), 'history.json');
}

function readHistory() {
  try {
    return JSON.parse(fs.readFileSync(getHistoryPath(), 'utf-8'));
  } catch {
    return [];
  }
}

function writeHistory(history) {
  fs.writeFileSync(getHistoryPath(), JSON.stringify(history, null, 2));
}

ipcMain.handle('history-list', async () => {
  return readHistory().map(({ id, type, label, source, thumbnail, updatedAt, messages }) => ({
    id, type, label, source, thumbnail, updatedAt,
    messageCount: messages.length,
  }));
});

ipcMain.handle('history-load', async (_event, id) => {
  return readHistory().find((h) => h.id === id) || null;
});

ipcMain.handle('history-save', async (_event, conversation) => {
  const history = readHistory();
  const idx = history.findIndex((h) => h.id === conversation.id);
  conversation.updatedAt = Date.now();
  if (idx >= 0) {
    history[idx] = conversation;
  } else {
    history.unshift(conversation);
  }
  writeHistory(history);
  return true;
});

ipcMain.handle('history-delete', async (_event, id) => {
  writeHistory(readHistory().filter((h) => h.id !== id));
  return true;
});

app.whenReady().then(() => {
  fixPath();
  createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
