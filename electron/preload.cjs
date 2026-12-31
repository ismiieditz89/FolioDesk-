const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('folioDesktop', {
  isElectron: true,
  openFileDialog: () => ipcRenderer.invoke('foliodesk:open-dialog'),
  onOpenFile: (callback) => {
    ipcRenderer.on('foliodesk:open-file', (_event, payload) => callback(payload));
  },
});
