const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('PROGRAMM', {
  pose: s => ipcRenderer.send('pose', s),
  kopieren: () => ipcRenderer.send('kopieren'),
  global: on => ipcRenderer.invoke('global', !!on),
  taste: f => ipcRenderer.on('taste', (e, k) => f(k))
});
