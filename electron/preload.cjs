const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld('jarvis', {
  status: () => invoke('jarvis:status'),
  settingsGet: () => invoke('jarvis:settings-get'),
  settingsSave: (payload) => invoke('jarvis:settings-save', payload),
  ask: (prompt) => invoke('jarvis:text', { prompt }),
  quiz: (payload) => invoke('jarvis:quiz', payload),
  diagram: (topic) => invoke('jarvis:diagram', { topic }),
  transcribe: (payload) => invoke('jarvis:transcribe', payload),
});
