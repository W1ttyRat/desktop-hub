// IPC contracts shared by main, preload and renderer. Keep every channel typed here.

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
  projectsChanged: 'projects:changed'
} as const
