const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('notefurlDesktop', {
  ai: (action, mode, value) => ipcRenderer.invoke('notefurl:ai', action, mode, value),
  onAIProgress: listener => ipcRenderer.on('notefurl:progress', (_event, message) => listener(message)),
  load: () => ipcRenderer.invoke('notefurl:load'),
  save: (records) => ipcRenderer.invoke('notefurl:save', records),
  exportFile: (kind, date, data) => ipcRenderer.invoke('notefurl:export', kind, date, data),
  onReminders: (listener) => {
    ipcRenderer.on('notefurl:reminders', (_event, titles) => listener(titles));
  },
});
