const $ = (sel) => document.querySelector(sel);

// State
let currentContent = null;
let currentConversationId = null;
let chatHistory = [];
let currentMode = 'cli';

// Elements
const setupScreen = $('#setup-screen');
const appLayout = $('#app-layout');
const inputScreen = $('#input-screen');
const chatScreen = $('#chat-screen');
const modeCliBtn = $('#mode-cli-btn');
const modeApiBtn = $('#mode-api-btn');
const cliSetup = $('#cli-setup');
const apiSetup = $('#api-setup');
const cliStatus = $('#cli-status');
const apiKeyInput = $('#api-key-input');
const setupContinueBtn = $('#setup-continue-btn');
const newChatBtn = $('#new-chat-btn');
const settingsBtn = $('#settings-btn');
const historyList = $('#history-list');
const contentInput = $('#content-input');
const inputTypeBadge = $('#input-type-badge');
const loadBtn = $('#load-btn');
const inputError = $('#input-error');
const contentLabel = $('#content-label');
const chatMessages = $('#chat-messages');
const chatInput = $('#chat-input');
const sendBtn = $('#send-btn');

// --- Screen management ---
function showSetup() {
  setupScreen.classList.remove('hidden');
  appLayout.classList.add('hidden');
  checkCliStatus();
}

function showApp() {
  setupScreen.classList.add('hidden');
  appLayout.classList.remove('hidden');
  showPanel(inputScreen);
  loadHistory();
}

function showPanel(panel) {
  [inputScreen, chatScreen].forEach((s) => s.classList.add('hidden'));
  panel.classList.remove('hidden');
}

// --- Setup ---
async function checkCliStatus() {
  const available = await window.api.checkCli();
  cliStatus.textContent = available
    ? 'Claude CLI detected'
    : 'Claude CLI not found — install it above';
  cliStatus.className = `cli-status ${available ? 'ok' : 'missing'}`;
}

modeCliBtn.addEventListener('click', () => {
  currentMode = 'cli';
  modeCliBtn.classList.add('active');
  modeApiBtn.classList.remove('active');
  cliSetup.classList.remove('hidden');
  apiSetup.classList.add('hidden');
});

modeApiBtn.addEventListener('click', () => {
  currentMode = 'api';
  modeApiBtn.classList.add('active');
  modeCliBtn.classList.remove('active');
  apiSetup.classList.remove('hidden');
  cliSetup.classList.add('hidden');
});

setupContinueBtn.addEventListener('click', async () => {
  if (currentMode === 'api') {
    const key = apiKeyInput.value.trim();
    if (!key) return;
    await window.api.saveSettings({ mode: 'api', apiKey: key });
  } else {
    await window.api.saveSettings({ mode: 'cli' });
  }
  showApp();
});

settingsBtn.addEventListener('click', () => {
  showSetup();
});

// --- Init ---
async function init() {
  const settings = await window.api.getSettings();

  if (settings.mode === 'api' && settings.hasApiKey) {
    showApp();
    return;
  }

  if (settings.mode === 'cli') {
    const cliOk = await window.api.checkCli();
    if (cliOk) {
      showApp();
      return;
    }
  }

  // First run or CLI missing — show setup
  showSetup();
}

// --- Helpers ---
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function timeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

const typeIcons = { youtube: '\u25B6', url: '\u{1F310}', text: '\u{1F4C4}' };

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- History sidebar ---
async function loadHistory() {
  const items = await window.api.historyList();
  historyList.innerHTML = '';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'history-meta';
    empty.style.padding = '12px 10px';
    empty.textContent = 'No conversations yet';
    historyList.appendChild(empty);
    return;
  }
  items.forEach((item) => {
    const el = document.createElement('div');
    el.className = 'history-item';
    if (item.id === currentConversationId) el.classList.add('active');
    el.dataset.id = item.id;
    const thumb = item.thumbnail
      ? `<img class="history-thumb" src="${item.thumbnail}" alt="" />`
      : `<span class="history-type-icon">${typeIcons[item.type] || '\u{1F4C4}'}</span>`;
    el.innerHTML = `
      ${thumb}
      <div class="history-info">
        <div class="history-label">${escapeHtml(item.label)}</div>
        <div class="history-meta">${item.messageCount} msgs &middot; ${timeAgo(item.updatedAt)}</div>
      </div>
      <button class="history-delete" title="Delete">&times;</button>
    `;
    el.addEventListener('click', (e) => {
      if (e.target.closest('.history-delete')) return;
      resumeConversation(item.id);
    });
    el.querySelector('.history-delete').addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.api.historyDelete(item.id);
      if (item.id === currentConversationId) {
        currentContent = null;
        currentConversationId = null;
        chatHistory = [];
        showPanel(inputScreen);
      }
      loadHistory();
    });
    historyList.appendChild(el);
  });
}

function highlightActive() {
  historyList.querySelectorAll('.history-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.id === currentConversationId);
  });
}

async function resumeConversation(id) {
  const conversation = await window.api.historyLoad(id);
  if (!conversation) return;

  currentConversationId = conversation.id;
  currentContent = {
    type: conversation.type,
    content: conversation.content,
    source: conversation.source,
    label: conversation.label,
    thumbnail: conversation.thumbnail,
  };
  chatHistory = conversation.messages;

  chatMessages.innerHTML = '';
  contentLabel.textContent = currentContent.label;
  chatHistory.forEach((m) => addMessage(m.role, m.content));

  showPanel(chatScreen);
  highlightActive();
  chatInput.focus();
}

async function saveConversation() {
  if (!currentContent) return;
  await window.api.historySave({
    id: currentConversationId,
    type: currentContent.type,
    content: currentContent.content,
    source: currentContent.source,
    label: currentContent.label,
    thumbnail: currentContent.thumbnail || null,
    messages: chatHistory,
  });
  loadHistory();
}

// --- New chat ---
newChatBtn.addEventListener('click', () => {
  if (currentContent && chatHistory.length) saveConversation();
  currentContent = null;
  currentConversationId = null;
  chatHistory = [];
  contentInput.value = '';
  inputTypeBadge.textContent = '';
  inputTypeBadge.className = 'badge';
  inputError.classList.add('hidden');
  showPanel(inputScreen);
  highlightActive();
  contentInput.focus();
});

// --- Input type badge ---
function detectType(text) {
  const trimmed = text.trim();
  if (/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)/.test(trimmed)) return 'youtube';
  if (/^https?:\/\//i.test(trimmed)) return 'url';
  if (trimmed.length > 0) return 'text';
  return '';
}

const typeLabels = { youtube: 'YouTube Video', url: 'Website URL', text: 'Plain Text' };

contentInput.addEventListener('input', () => {
  const type = detectType(contentInput.value);
  if (type) {
    inputTypeBadge.textContent = typeLabels[type];
    inputTypeBadge.className = `badge ${type}`;
  } else {
    inputTypeBadge.textContent = '';
    inputTypeBadge.className = 'badge';
  }
});

// --- Load content ---
loadBtn.addEventListener('click', async () => {
  const input = contentInput.value.trim();
  if (!input) return;

  loadBtn.disabled = true;
  loadBtn.textContent = 'Loading...';
  inputError.classList.add('hidden');

  try {
    currentContent = await window.api.processInput(input);
    currentConversationId = genId();
    chatHistory = [];
    chatMessages.innerHTML = '';
    contentLabel.textContent = currentContent.label;

    addMessage(
      'assistant',
      `Content loaded! I've read through this ${currentContent.type === 'youtube' ? 'video transcript' : currentContent.type === 'url' ? 'webpage' : 'text'} (${currentContent.content.length.toLocaleString()} characters). Ask me anything about it.`
    );

    await saveConversation();
    showPanel(chatScreen);
    chatInput.focus();
  } catch (err) {
    inputError.textContent = err.message;
    inputError.classList.remove('hidden');
  } finally {
    loadBtn.disabled = false;
    loadBtn.textContent = 'Load Content';
  }
});

// --- Chat ---
function addMessage(role, content) {
  const div = document.createElement('div');
  div.className = `message ${role}`;
  if (role === 'assistant') {
    div.innerHTML = window.api.renderMarkdown(content);
  } else {
    div.textContent = content;
  }
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return div;
}

async function sendMessage() {
  const text = chatInput.value.trim();
  if (!text || !currentContent) return;

  chatInput.value = '';
  addMessage('user', text);
  chatHistory.push({ role: 'user', content: text });

  const thinkingEl = addMessage('thinking', '');
  thinkingEl.innerHTML = 'Thinking<span class="thinking-dots"><span></span><span></span><span></span></span>';
  sendBtn.disabled = true;
  chatInput.disabled = true;

  try {
    const response = await window.api.chat({
      context: currentContent.content,
      messages: chatHistory,
    });

    thinkingEl.remove();
    addMessage('assistant', response);
    chatHistory.push({ role: 'assistant', content: response });
    saveConversation();
  } catch (err) {
    thinkingEl.remove();
    addMessage('assistant', `Error: ${err.message}`);
  } finally {
    sendBtn.disabled = false;
    chatInput.disabled = false;
    chatInput.focus();
  }
}

sendBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Boot
init();
