const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('notefurlDesktop', {
  load: () => ipcRenderer.invoke('notefurl:load'),
  save: (records) => ipcRenderer.invoke('notefurl:save', records),
  exportFile: (kind, date, data) => ipcRenderer.invoke('notefurl:export', kind, date, data),
  onReminders: (listener) => {
    ipcRenderer.on('notefurl:reminders', (_event, titles) => listener(titles));
  },
});
