import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type HubApi, type Project, type SessionEvent } from '@shared/ipc'
import type { MascotInputs } from '@shared/mascot'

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
  },
  pet: {
    pushInputs: (inputs) => ipcRenderer.send(IPC.petPushInputs, inputs),
    onInputs: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, i: MascotInputs): void => cb(i)
      ipcRenderer.on(IPC.petInputs, listener)
      return () => ipcRenderer.removeListener(IPC.petInputs, listener)
    },
    onShown: (cb) => {
      const listener = (): void => cb()
      ipcRenderer.on(IPC.petShown, listener)
      return () => ipcRenderer.removeListener(IPC.petShown, listener)
    },
    setInteractive: (on) => ipcRenderer.send(IPC.petInteractive, on),
    dragStart: () => ipcRenderer.send(IPC.petDragStart),
    dragMove: () => ipcRenderer.send(IPC.petDragMove),
    dragEnd: () => ipcRenderer.send(IPC.petDragEnd),
    click: () => ipcRenderer.send(IPC.petClick)
  },
  persona: {
    freshLine: (event) => ipcRenderer.invoke(IPC.personaFreshLine, event)
  },
  sessions: {
    open: (req) => ipcRenderer.invoke(IPC.sessionOpen, req),
    send: (tabId, text) => ipcRenderer.invoke(IPC.sessionSend, tabId, text),
    interrupt: (tabId) => ipcRenderer.invoke(IPC.sessionInterrupt, tabId),
    setModel: (tabId, model) => ipcRenderer.invoke(IPC.sessionSetModel, tabId, model),
    setPermissionMode: (tabId, mode) => ipcRenderer.invoke(IPC.sessionSetPermissionMode, tabId, mode),
    respondPermission: (tabId, requestId, decision) =>
      ipcRenderer.invoke(IPC.sessionRespondPermission, tabId, requestId, decision),
    close: (tabId) => ipcRenderer.invoke(IPC.sessionClose, tabId),
    list: (path) => ipcRenderer.invoke(IPC.sessionList, path),
    onEvent: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, ev: SessionEvent): void => cb(ev)
      ipcRenderer.on(IPC.sessionEvent, listener)
      return () => ipcRenderer.removeListener(IPC.sessionEvent, listener)
    }
  }
}

contextBridge.exposeInMainWorld('hub', api)
