import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type HubApi, type Project, type SessionEvent } from '@shared/ipc'
import type { MascotInputs } from '@shared/mascot/mascot'
import type { BreakAction, BreakState } from '@shared/pet/breaks'
import type { Pose } from '@shared/mascot/pose'
import type { TestAnim } from '@shared/mascot/testAnim'
import type { MediaKind } from '@shared/pet/media'
import type { VoiceEvent } from '@shared/voice/voice'
import type { TermEvent } from '@shared/tools/terminal'
import type { BrowserState } from '@shared/tools/browser'
import type { QuickPromptRequest } from '@shared/ui/hotkey'
import type { Task } from '@shared/notifications/tasks'
import type { Briefing, RoutinesState } from '@shared/notifications/routines'
import type { Report, ReportState } from '@shared/notifications/report'
import type { PcNotifySource, PcNotifyState } from '@shared/notifications/pcnotify'
import type { PhoneState } from '@shared/notifications/phone'

const api: HubApi = {
  // Not a channel: main passes `--hub-startup` to the HUD window on a login (tray) launch.
  launch: { startup: process.argv.includes('--hub-startup') },
  window: {
    minimize: () => ipcRenderer.send(IPC.winMinimize),
    toggleMaximize: () => ipcRenderer.send(IPC.winToggleMax),
    close: () => ipcRenderer.send(IPC.winClose)
  },
  theme: {
    get: () => ipcRenderer.invoke(IPC.themeGet),
    set: (theme) => ipcRenderer.invoke(IPC.themeSet, theme)
  },
  firstRun: {
    isDone: () => ipcRenderer.invoke(IPC.firstRunGet),
    setDone: (done) => ipcRenderer.invoke(IPC.firstRunSet, done)
  },
  appearance: {
    get: () => ipcRenderer.invoke(IPC.appearanceGet),
    set: (next) => ipcRenderer.invoke(IPC.appearanceSet, next),
    reset: () => ipcRenderer.invoke(IPC.appearanceReset),
    onChanged: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, a: Parameters<typeof cb>[0]): void => cb(a)
      ipcRenderer.on(IPC.appearanceChanged, listener)
      return () => ipcRenderer.removeListener(IPC.appearanceChanged, listener)
    }
  },
  auth: {
    getState: () => ipcRenderer.invoke(IPC.authGetState),
    choose: (choice) => ipcRenderer.invoke(IPC.authChoose, choice),
    reset: () => ipcRenderer.invoke(IPC.authReset),
    ping: () => ipcRenderer.invoke(IPC.authPing)
  },
  packs: {
    list: () => ipcRenderer.invoke(IPC.packsList),
    import: (kind, name) => ipcRenderer.invoke(IPC.packsImport, kind, name),
    importFile: (file, name) => ipcRenderer.invoke(IPC.packsImportPath, webUtils.getPathForFile(file), name),
    export: (character) => ipcRenderer.invoke(IPC.packsExport, character),
    remove: (id) => ipcRenderer.invoke(IPC.packsRemove, id),
    files: (id, pose) => ipcRenderer.invoke(IPC.packsFiles, id, pose),
    onChanged: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, packs: Parameters<typeof cb>[0]): void => cb(packs)
      ipcRenderer.on(IPC.packsChanged, listener)
      return () => ipcRenderer.removeListener(IPC.packsChanged, listener)
    }
  },
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectsList),
    addManual: () => ipcRenderer.invoke(IPC.projectsAddManual),
    removeManual: (path) => ipcRenderer.invoke(IPC.projectsRemoveManual, path),
    setPinned: (path, pinned) => ipcRenderer.invoke(IPC.projectsSetPinned, path, pinned),
    setHidden: (path, hidden) => ipcRenderer.invoke(IPC.projectsSetHidden, path, hidden),
    gitInfo: (path) => ipcRenderer.invoke(IPC.projectsGitInfo, path),
    listSettings: () => ipcRenderer.invoke(IPC.projectsListSettings),
    setListSettings: (settings) => ipcRenderer.invoke(IPC.projectsSetListSettings, settings),
    onChanged: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, projects: Project[]): void => cb(projects)
      ipcRenderer.on(IPC.projectsChanged, listener)
      return () => ipcRenderer.removeListener(IPC.projectsChanged, listener)
    }
  },
  notes: {
    get: (path) => ipcRenderer.invoke(IPC.notesGet, path),
    set: (path, doc) => ipcRenderer.invoke(IPC.notesSet, path, doc)
  },
  shell: {
    get: () => ipcRenderer.invoke(IPC.shellGet),
    set: (next) => ipcRenderer.invoke(IPC.shellSet, next),
    reset: () => ipcRenderer.invoke(IPC.shellReset),
    onReset: (cb) => {
      const listener = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on(IPC.shellWasReset, listener)
      return () => ipcRenderer.removeListener(IPC.shellWasReset, listener)
    }
  },
  layout: {
    get: (page) => ipcRenderer.invoke(IPC.layoutGet, page),
    set: (page, l) => ipcRenderer.invoke(IPC.layoutSet, page, l),
    reset: (page) => ipcRenderer.invoke(IPC.layoutReset, page),
    presets: (page) => ipcRenderer.invoke(IPC.layoutPresets, page),
    savePreset: (page, name, l) => ipcRenderer.invoke(IPC.layoutSavePreset, page, name, l),
    deletePreset: (page, name) => ipcRenderer.invoke(IPC.layoutDeletePreset, page, name)
  },
  sessionOrg: {
    get: (path) => ipcRenderer.invoke(IPC.sessionOrgGet, path),
    set: (path, org) => ipcRenderer.invoke(IPC.sessionOrgSet, path, org)
  },
  clipboard: {
    writeText: (text) => ipcRenderer.invoke(IPC.clipboardWrite, text)
  },
  commands: {
    get: (path) => ipcRenderer.invoke(IPC.commandsGet, path),
    set: (path, list) => ipcRenderer.invoke(IPC.commandsSet, path, list)
  },
  terminal: {
    open: (path, commandId, cols, rows) => ipcRenderer.invoke(IPC.termOpen, path, commandId, cols, rows),
    peek: (id) => ipcRenderer.invoke(IPC.termPeek, id),
    runs: () => ipcRenderer.invoke(IPC.termRuns),
    write: (id, data) => ipcRenderer.send(IPC.termWrite, id, data),
    resize: (id, cols, rows) => ipcRenderer.send(IPC.termResize, id, cols, rows),
    kill: (id) => ipcRenderer.invoke(IPC.termKill, id),
    onEvent: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, ev: TermEvent): void => cb(ev)
      ipcRenderer.on(IPC.termEvent, listener)
      return () => ipcRenderer.removeListener(IPC.termEvent, listener)
    }
  },
  browser: {
    open: (id, url) => ipcRenderer.invoke(IPC.browserOpen, id, url),
    setBounds: (id, bounds) => ipcRenderer.send(IPC.browserBounds, id, bounds),
    nav: (id, action) => ipcRenderer.invoke(IPC.browserNav, id, action),
    go: (id, url) => ipcRenderer.invoke(IPC.browserGo, id, url),
    openExternal: (id) => ipcRenderer.invoke(IPC.browserExternal, id),
    close: (id) => ipcRenderer.invoke(IPC.browserClose, id),
    onState: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, s: BrowserState): void => cb(s)
      ipcRenderer.on(IPC.browserState, listener)
      return () => ipcRenderer.removeListener(IPC.browserState, listener)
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
    click: () => ipcRenderer.send(IPC.petClick),
    pat: () => ipcRenderer.send(IPC.petPat),
    onPatted: (cb) => {
      const listener = (): void => cb()
      ipcRenderer.on(IPC.petPatted, listener)
      return () => ipcRenderer.removeListener(IPC.petPatted, listener)
    },
    onCursor: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, g: { x: number; y: number; dist: number } | null): void => cb(g)
      ipcRenderer.on(IPC.petCursor, listener)
      return () => ipcRenderer.removeListener(IPC.petCursor, listener)
    },
    onClicked: (cb) => {
      const listener = (): void => cb()
      ipcRenderer.on(IPC.petClicked, listener)
      return () => ipcRenderer.removeListener(IPC.petClicked, listener)
    },
    setRoam: (on) => ipcRenderer.send(IPC.petRoamFlag, on),
    onRoam: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, on: boolean): void => cb(on)
      ipcRenderer.on(IPC.petRoam, listener)
      return () => ipcRenderer.removeListener(IPC.petRoam, listener)
    },
    walk: () => ipcRenderer.send(IPC.petWalk),
    onWalking: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, w: { moving: boolean; dir: 1 | -1 }): void => cb(w)
      ipcRenderer.on(IPC.petWalking, listener)
      return () => ipcRenderer.removeListener(IPC.petWalking, listener)
    },
    setMove: (m) => ipcRenderer.send(IPC.petMove, m),
    onZap: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, z: { phase: 'out' | 'in' | 'end'; ms: number; calm: boolean }): void => cb(z)
      ipcRenderer.on(IPC.petZap, listener)
      return () => ipcRenderer.removeListener(IPC.petZap, listener)
    },
    setCompanion: (c) => ipcRenderer.send(IPC.petCompanion, c),
    onMedia: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, kind: MediaKind): void => cb(kind)
      ipcRenderer.on(IPC.petMedia, listener)
      return () => ipcRenderer.removeListener(IPC.petMedia, listener)
    },
    setOptions: (o) => ipcRenderer.send(IPC.petOptions, o),
    displays: () => ipcRenderer.invoke(IPC.petDisplays),
    test: (anim) => ipcRenderer.send(IPC.petTest, anim),
    onTest: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, anim: TestAnim | null): void => cb(anim)
      ipcRenderer.on(IPC.petTest, listener)
      return () => ipcRenderer.removeListener(IPC.petTest, listener)
    },
    setBreak: (state) => ipcRenderer.send(IPC.petBreakState, state),
    onBreakState: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, s: BreakState): void => cb(s)
      ipcRenderer.on(IPC.petBreakState, listener)
      return () => ipcRenderer.removeListener(IPC.petBreakState, listener)
    },
    breakAction: (action) => ipcRenderer.send(IPC.petBreakAction, action),
    onBreakEvent: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, ev: BreakAction | 'alarm'): void => cb(ev)
      ipcRenderer.on(IPC.petBreakAction, listener)
      return () => ipcRenderer.removeListener(IPC.petBreakAction, listener)
    },
    onPose: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, p: { pose: Pose | null; facing: 1 | -1 | null }): void => cb(p)
      ipcRenderer.on(IPC.petPose, listener)
      return () => ipcRenderer.removeListener(IPC.petPose, listener)
    }
  },
  persona: {
    freshLine: (event, bond, character) => ipcRenderer.invoke(IPC.personaFreshLine, event, bond, character)
  },
  voice: {
    warm: () => ipcRenderer.invoke(IPC.voiceWarm),
    startListening: () => ipcRenderer.invoke(IPC.voiceListenStart),
    stopListening: () => ipcRenderer.invoke(IPC.voiceListenStop),
    engine: () => ipcRenderer.invoke(IPC.voiceEngine),
    transcribe: (samples) => ipcRenderer.invoke(IPC.voiceTranscribe, samples),
    wakeStart: (character) => ipcRenderer.invoke(IPC.voiceWakeStart, character),
    wakeAudio: (samples) => ipcRenderer.send(IPC.voiceWakeAudio, samples),
    wakeStop: () => ipcRenderer.invoke(IPC.voiceWakeStop),
    setMicLight: (light) => ipcRenderer.send(IPC.voiceMicSet, light),
    micLight: () => ipcRenderer.invoke(IPC.voiceMicGet),
    speak: (text, character) => ipcRenderer.invoke(IPC.voiceSpeak, text, character),
    stopSpeaking: () => ipcRenderer.invoke(IPC.voiceStopSpeak),
    modelStatus: (model) => ipcRenderer.invoke(IPC.voiceModelStatus, model),
    installModel: (model) => ipcRenderer.invoke(IPC.voiceModelInstall, model),
    onEvent: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, ev: VoiceEvent): void => cb(ev)
      ipcRenderer.on(IPC.voiceEvent, listener)
      return () => ipcRenderer.removeListener(IPC.voiceEvent, listener)
    },
    cloud: {
      get: () => ipcRenderer.invoke(IPC.voiceCloudGet),
      setEnabled: (on) => ipcRenderer.invoke(IPC.voiceCloudSetEnabled, on),
      choose: (character, id) => ipcRenderer.invoke(IPC.voiceCloudChoose, character, id),
      setKey: (key) => ipcRenderer.invoke(IPC.voiceCloudSetKey, key),
      addById: (label, input) => ipcRenderer.invoke(IPC.voiceCloudAddById, label, input),
      addFromFile: (label, transcript) => ipcRenderer.invoke(IPC.voiceCloudAddFromFile, label, transcript),
      remove: (id) => ipcRenderer.invoke(IPC.voiceCloudRemove, id)
    }
  },
  quick: {
    getHotkey: () => ipcRenderer.invoke(IPC.quickGetHotkey),
    setHotkey: (s) => ipcRenderer.invoke(IPC.quickSetHotkey, s),
    submit: (req) => ipcRenderer.invoke(IPC.quickSubmit, req),
    open: () => ipcRenderer.send(IPC.quickOpen),
    hide: () => ipcRenderer.send(IPC.quickHide),
    onShown: (cb) => {
      const listener = (): void => cb()
      ipcRenderer.on(IPC.quickShown, listener)
      return () => ipcRenderer.removeListener(IPC.quickShown, listener)
    },
    onPrompt: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, r: QuickPromptRequest): void => cb(r)
      ipcRenderer.on(IPC.quickPrompt, listener)
      return () => ipcRenderer.removeListener(IPC.quickPrompt, listener)
    }
  },
  tasks: {
    list: () => ipcRenderer.invoke(IPC.tasksList),
    onChange: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, t: Task[]): void => cb(t)
      ipcRenderer.on(IPC.tasksChanged, listener)
      return () => ipcRenderer.removeListener(IPC.tasksChanged, listener)
    },
    onFocus: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, f: { id: string; kind: Task['kind']; path: string }): void => cb(f)
      ipcRenderer.on(IPC.tasksFocus, listener)
      return () => ipcRenderer.removeListener(IPC.tasksFocus, listener)
    },
    dismiss: (id, since) => ipcRenderer.invoke(IPC.tasksDismiss, id, since),
    getSettings: () => ipcRenderer.invoke(IPC.tasksGetSettings),
    setSettings: (s) => ipcRenderer.invoke(IPC.tasksSetSettings, s)
  },
  outside: {
    get: () => ipcRenderer.invoke(IPC.outsideGet),
    set: (s) => ipcRenderer.invoke(IPC.outsideSet, s)
  },
  phone: {
    get: () => ipcRenderer.invoke(IPC.phoneGet),
    set: (s) => ipcRenderer.invoke(IPC.phoneSet, s),
    setTopic: (t) => ipcRenderer.invoke(IPC.phoneSetTopic, t),
    test: () => ipcRenderer.invoke(IPC.phoneTest),
    onState: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, s: PhoneState): void => cb(s)
      ipcRenderer.on(IPC.phoneState, listener)
      return () => ipcRenderer.removeListener(IPC.phoneState, listener)
    }
  },
  pcNotify: {
    get: () => ipcRenderer.invoke(IPC.pcNotifyGet),
    set: (s) => ipcRenderer.invoke(IPC.pcNotifySet, s),
    onEvent: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, p: { source: PcNotifySource }): void => cb(p)
      ipcRenderer.on(IPC.pcNotifyEvent, listener)
      return () => ipcRenderer.removeListener(IPC.pcNotifyEvent, listener)
    },
    onState: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, s: PcNotifyState): void => cb(s)
      ipcRenderer.on(IPC.pcNotifyState, listener)
      return () => ipcRenderer.removeListener(IPC.pcNotifyState, listener)
    }
  },
  routines: {
    get: () => ipcRenderer.invoke(IPC.routinesGet),
    set: (s) => ipcRenderer.invoke(IPC.routinesSet, s),
    runNow: () => ipcRenderer.invoke(IPC.routinesRun),
    onState: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, s: RoutinesState): void => cb(s)
      ipcRenderer.on(IPC.routinesState, listener)
      return () => ipcRenderer.removeListener(IPC.routinesState, listener)
    },
    onBriefing: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, b: Briefing): void => cb(b)
      ipcRenderer.on(IPC.routinesBriefing, listener)
      return () => ipcRenderer.removeListener(IPC.routinesBriefing, listener)
    }
  },
  report: {
    get: () => ipcRenderer.invoke(IPC.reportGet),
    set: (s) => ipcRenderer.invoke(IPC.reportSet, s),
    runNow: () => ipcRenderer.invoke(IPC.reportRun),
    onState: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, s: ReportState): void => cb(s)
      ipcRenderer.on(IPC.reportState, listener)
      return () => ipcRenderer.removeListener(IPC.reportState, listener)
    },
    onDone: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, r: Report): void => cb(r)
      ipcRenderer.on(IPC.reportDone, listener)
      return () => ipcRenderer.removeListener(IPC.reportDone, listener)
    },
    onShow: (cb) => {
      const listener = (): void => cb()
      ipcRenderer.on(IPC.reportShow, listener)
      return () => ipcRenderer.removeListener(IPC.reportShow, listener)
    }
  },
  git: {
    status: (p) => ipcRenderer.invoke(IPC.gitStatus, p),
    branches: (p) => ipcRenderer.invoke(IPC.gitBranches, p),
    log: (p) => ipcRenderer.invoke(IPC.gitLog, p),
    stashes: (p) => ipcRenderer.invoke(IPC.gitStashes, p),
    diff: (p, file, staged) => ipcRenderer.invoke(IPC.gitDiff, p, file, staged),
    run: (p, action) => ipcRenderer.invoke(IPC.gitRun, p, action),
    suggestMessage: (p) => ipcRenderer.invoke(IPC.gitSuggestMessage, p),
    onChanged: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, path: string): void => cb(path)
      ipcRenderer.on(IPC.gitChanged, listener)
      return () => ipcRenderer.removeListener(IPC.gitChanged, listener)
    }
  },
  worktrees: {
    info: (p) => ipcRenderer.invoke(IPC.worktreesInfo, p),
    setDefault: (on) => ipcRenderer.invoke(IPC.worktreesSetDefault, on),
    merge: (p, wt) => ipcRenderer.invoke(IPC.worktreesMerge, p, wt),
    remove: (p, wt, force) => ipcRenderer.invoke(IPC.worktreesRemove, p, wt, force)
  },
  usage: {
    get: () => ipcRenderer.invoke(IPC.usageGet),
    clear: () => ipcRenderer.invoke(IPC.usageClear),
    exportCsv: () => ipcRenderer.invoke(IPC.usageExport),
    onChanged: (cb) => {
      const listener = (): void => cb()
      ipcRenderer.on(IPC.usageChanged, listener)
      return () => ipcRenderer.removeListener(IPC.usageChanged, listener)
    }
  },
  limits: {
    get: () => ipcRenderer.invoke(IPC.limitsGet),
    refresh: () => ipcRenderer.invoke(IPC.limitsRefresh),
    onChanged: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, v: Parameters<typeof cb>[0]): void => cb(v)
      ipcRenderer.on(IPC.limitsChanged, listener)
      return () => ipcRenderer.removeListener(IPC.limitsChanged, listener)
    }
  },
  stats: {
    get: (req) => ipcRenderer.invoke(IPC.statsGet, req),
    log: (kind) => ipcRenderer.invoke(IPC.statsLog, kind),
    clear: () => ipcRenderer.invoke(IPC.statsClear),
    info: () => ipcRenderer.invoke(IPC.statsInfo),
    onChanged: (cb) => {
      const listener = (): void => cb()
      ipcRenderer.on(IPC.statsChanged, listener)
      return () => ipcRenderer.removeListener(IPC.statsChanged, listener)
    }
  },
  sessions: {
    open: (req) => ipcRenderer.invoke(IPC.sessionOpen, req),
    send: (tabId, text, images) => ipcRenderer.invoke(IPC.sessionSend, tabId, text, images),
    interrupt: (tabId) => ipcRenderer.invoke(IPC.sessionInterrupt, tabId),
    setModel: (tabId, model) => ipcRenderer.invoke(IPC.sessionSetModel, tabId, model),
    setPermissionMode: (tabId, mode) => ipcRenderer.invoke(IPC.sessionSetPermissionMode, tabId, mode),
    respondPermission: (tabId, requestId, decision, answer) =>
      ipcRenderer.invoke(IPC.sessionRespondPermission, tabId, requestId, decision, answer),
    setPreset: (tabId, preset) => ipcRenderer.invoke(IPC.sessionSetPreset, tabId, preset),
    projectPreset: (path) => ipcRenderer.invoke(IPC.sessionProjectPreset, path),
    setProjectPreset: (path, preset) => ipcRenderer.invoke(IPC.sessionSetProjectPreset, path, preset),
    rewindPreview: (tabId, messageId) => ipcRenderer.invoke(IPC.sessionRewindPreview, tabId, messageId),
    rewind: (tabId, messageId, scope) => ipcRenderer.invoke(IPC.sessionRewind, tabId, messageId, scope),
    revertFile: (tabId, changeId, path) => ipcRenderer.invoke(IPC.sessionRevertFile, tabId, changeId, path),
    close: (tabId) => ipcRenderer.invoke(IPC.sessionClose, tabId),
    trusted: (path) => ipcRenderer.invoke(IPC.sessionTrusted, path),
    trust: (path) => ipcRenderer.invoke(IPC.sessionTrust, path),
    list: (path) => ipcRenderer.invoke(IPC.sessionList, path),
    onEvent: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, ev: SessionEvent): void => cb(ev)
      ipcRenderer.on(IPC.sessionEvent, listener)
      return () => ipcRenderer.removeListener(IPC.sessionEvent, listener)
    }
  }
}

contextBridge.exposeInMainWorld('hub', api)
