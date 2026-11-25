// Bridge between the pet page and the main process.
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('pet', {
  onCursor: (cb) => ipcRenderer.on('cursor', (_e, p) => cb(p)),
  moveBy: (dx, dy) => ipcRenderer.send('move-by', dx, dy),
  menu: () => ipcRenderer.send('menu'),
})
