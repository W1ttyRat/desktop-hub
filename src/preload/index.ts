import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type HubApi } from '@shared/ipc'

const api: HubApi = {
  window: {
    minimize: () => ipcRenderer.send(IPC.winMinimize),
    toggleMaximize: () => ipcRenderer.send(IPC.winToggleMax),
    close: () => ipcRenderer.send(IPC.winClose)
  },
  theme: {
    get: () => ipcRenderer.invoke(IPC.themeGet),
    set: (theme) => ipcRenderer.invoke(IPC.themeSet, theme)
  },
  auth: {
    getState: () => ipcRenderer.invoke(IPC.authGetState),
    choose: (choice) => ipcRenderer.invoke(IPC.authChoose, choice),
    reset: () => ipcRenderer.invoke(IPC.authReset),
    ping: () => ipcRenderer.invoke(IPC.authPing)
  }
}

contextBridge.exposeInMainWorld('hub', api)
