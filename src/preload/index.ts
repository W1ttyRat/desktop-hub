import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type HubApi, type Project } from '@shared/ipc'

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
  },
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectsList),
    addManual: () => ipcRenderer.invoke(IPC.projectsAddManual),
    removeManual: (path) => ipcRenderer.invoke(IPC.projectsRemoveManual, path),
    setPinned: (path, pinned) => ipcRenderer.invoke(IPC.projectsSetPinned, path, pinned),
    setHidden: (path, hidden) => ipcRenderer.invoke(IPC.projectsSetHidden, path, hidden),
    onChanged: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, projects: Project[]): void => cb(projects)
      ipcRenderer.on(IPC.projectsChanged, listener)
      return () => ipcRenderer.removeListener(IPC.projectsChanged, listener)
    }
  }
}

contextBridge.exposeInMainWorld('hub', api)
