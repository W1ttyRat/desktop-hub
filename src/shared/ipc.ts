// IPC contracts shared by main, preload and renderer. Keep every channel typed here.
import type { MascotInputs } from './mascot'
import type { PersonaEvent } from './persona'

export const THEMES = ['violet-mint', 'amber-ice', 'crimson-white'] as const
export type ThemeId = (typeof THEMES)[number]

/** 'api-key' = mode (a); 'local-login' = mode (b), only exists when ALLOW_LOCAL_LOGIN is on. */
export type AuthMode = 'api-key' | 'local-login'

export interface AuthState {
  mode: AuthMode | null
  hasKey: boolean
  localLoginAvailable: boolean
  localLoginWarningAcked: boolean
}

export type AuthChoice =
  | { mode: 'api-key'; apiKey: string }
  | { mode: 'local-login'; acknowledgeWarning: true }

export interface PingResult {
  ok: boolean
  text: string
  error?: string
}

export type ProjectSource = 'documents' | 'manual'

/** One project folder card. `path` is the identity key. */
export interface Project {
  path: string
  name: string
  source: ProjectSource
  /** Manual folder that no longer exists on disk. */
  missing: boolean
  pinned: boolean
  hidden: boolean
}

/** One resumable session in the hub's own index (the SDK keeps the transcript itself). */
export interface SessionIndexEntry {
  sessionId: string
  cwd: string
  title: string
  lastUsed: number
}

export interface SessionCommand {
  name: string
  description: string
  argumentHint: string
}

export interface SessionModel {
  value: string
  displayName: string
}

export type SessionStatus = 'starting' | 'idle' | 'running' | 'error' | 'closed'

/** Same names as the SDK's `PermissionMode` (verified in sdk.d.ts). */
export const PERMISSION_MODE_IDS = ['default', 'acceptEdits', 'plan', 'auto', 'dontAsk', 'bypassPermissions'] as const
export type PermissionModeId = (typeof PERMISSION_MODE_IDS)[number]

export type PermissionDecision = 'allow' | 'deny' | 'always'

/** Everything the renderer needs to draw a transcript; deliberately not the raw SDK message shape. */
export type SessionEventBody =
  | { kind: 'status'; status: SessionStatus; error?: string }
  /** Process is up (control handshake done): commands and models are known. */
  | { kind: 'ready'; commands: SessionCommand[]; models: SessionModel[] }
  /** The CLI's system init; with streaming input it only arrives once the first message is sent. */
  | { kind: 'init'; sessionId: string; model: string }
  | { kind: 'user'; id: string; text: string }
  | { kind: 'text'; id: string; text: string }
  | { kind: 'tool_use'; id: string; name: string; input: string }
  | { kind: 'tool_result'; id: string; text: string; isError: boolean }
  | { kind: 'result'; costUsd: number; isError: boolean; error?: string }
  | { kind: 'notice'; text: string }
  | { kind: 'mode'; mode: PermissionModeId }
  /** Claude wants to use a tool and the mode says to ask. Answer with `sessions.respondPermission`. */
  | {
      kind: 'permission_request'
      requestId: string
      toolName: string
      /** Pretty-printed tool input (truncated). */
      input: string
      title?: string
      reason?: string
      /** False when no safe always-allow rule can be derived. */
      canAlwaysAllow: boolean
    }
  | { kind: 'permission_resolved'; requestId: string }

export type SessionEvent = SessionEventBody & { tabId: string }

export interface OpenSessionRequest {
  /** Project folder; must be one the scanner lists. */
  path: string
  /** Resume this session id (same cwd). */
  resumeSessionId?: string
}

export interface OpenSessionResult {
  tabId: string
  /** Prior transcript when resuming. */
  history: SessionEventBody[]
}

/** The API exposed on `window.hub` by the preload script. */
export interface HubApi {
  window: {
    minimize(): void
    toggleMaximize(): void
    close(): void
  }
  theme: {
    get(): Promise<ThemeId>
    set(theme: ThemeId): Promise<void>
  }
  auth: {
    getState(): Promise<AuthState>
    choose(choice: AuthChoice): Promise<AuthState>
    reset(): Promise<AuthState>
    /** One-shot test call to Claude with the current auth mode. */
    ping(): Promise<PingResult>
  }
  projects: {
    list(): Promise<Project[]>
    /** Opens a native folder picker in main; resolves to the new list (unchanged if cancelled). */
    addManual(): Promise<Project[]>
    removeManual(path: string): Promise<Project[]>
    setPinned(path: string, pinned: boolean): Promise<Project[]>
    setHidden(path: string, hidden: boolean): Promise<Project[]>
    /** Fires when the folder watcher sees a change. Returns an unsubscribe function. */
    onChanged(cb: (projects: Project[]) => void): () => void
  }
  pet: {
    /** HUD → pet: mirror the mascot inputs (main relays them to the pet window). */
    pushInputs(inputs: MascotInputs): void
    /** Pet side: receive mirrored inputs. */
    onInputs(cb: (inputs: MascotInputs) => void): () => void
    /** Pet side: fires each time the pet is shown (re-read the theme). */
    onShown(cb: () => void): () => void
    /** Pet side: true while the pointer is over the mascot (window takes mouse), false = click-through. */
    setInteractive(on: boolean): void
    dragStart(): void
    dragMove(): void
    dragEnd(): void
    /** A click without drag: restore the HUD. */
    click(): void
  }
  persona: {
    /** One fresh line from Claude for `event`, or null (failure/timeout/not signed in): use the bank then. */
    freshLine(event: PersonaEvent): Promise<string | null>
  }
  sessions: {
    open(req: OpenSessionRequest): Promise<OpenSessionResult>
    send(tabId: string, text: string): Promise<void>
    interrupt(tabId: string): Promise<void>
    setModel(tabId: string, model: string): Promise<void>
    setPermissionMode(tabId: string, mode: PermissionModeId): Promise<void>
    respondPermission(tabId: string, requestId: string, decision: PermissionDecision): Promise<void>
    close(tabId: string): Promise<void>
    /** Resumable sessions for one project folder, newest first. */
    list(path: string): Promise<SessionIndexEntry[]>
    onEvent(cb: (e: SessionEvent) => void): () => void
  }
}

export const IPC = {
  winMinimize: 'win:minimize',
  winToggleMax: 'win:toggle-max',
  winClose: 'win:close',
  themeGet: 'theme:get',
  themeSet: 'theme:set',
  authGetState: 'auth:get-state',
  authChoose: 'auth:choose',
  authReset: 'auth:reset',
  authPing: 'auth:ping',
  projectsList: 'projects:list',
  projectsAddManual: 'projects:add-manual',
  projectsRemoveManual: 'projects:remove-manual',
  projectsSetPinned: 'projects:set-pinned',
  projectsSetHidden: 'projects:set-hidden',
  projectsChanged: 'projects:changed',
  personaFreshLine: 'persona:fresh-line',
  petPushInputs: 'pet:push-inputs',
  petInputs: 'pet:inputs',
  petShown: 'pet:shown',
  petInteractive: 'pet:interactive',
  petDragStart: 'pet:drag-start',
  petDragMove: 'pet:drag-move',
  petDragEnd: 'pet:drag-end',
  petClick: 'pet:click',
  sessionOpen: 'session:open',
  sessionSend: 'session:send',
  sessionInterrupt: 'session:interrupt',
  sessionSetModel: 'session:set-model',
  sessionSetPermissionMode: 'session:set-permission-mode',
  sessionRespondPermission: 'session:respond-permission',
  sessionClose: 'session:close',
  sessionList: 'session:list',
  sessionEvent: 'session:event'
} as const
