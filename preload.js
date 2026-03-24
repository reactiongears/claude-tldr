const { contextBridge, ipcRenderer } = require('electron');

let renderMarkdown;
try {
  const { marked } = require('marked');
  marked.setOptions({ breaks: true, gfm: true });
  renderMarkdown = (text) => marked.parse(text);
} catch (e) {
  console.error('Failed to load marked:', e);
  renderMarkdown = (text) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

contextBridge.exposeInMainWorld('api', {
  checkCli: () => ipcRenderer.invoke('check-cli'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  processInput: (input) => ipcRenderer.invoke('process-input', input),
  chat: (payload) => ipcRenderer.invoke('chat', payload),
  historyList: () => ipcRenderer.invoke('history-list'),
  historyLoad: (id) => ipcRenderer.invoke('history-load', id),
  historySave: (conversation) => ipcRenderer.invoke('history-save', conversation),
  historyDelete: (id) => ipcRenderer.invoke('history-delete', id),
  renderMarkdown,
});
