// IPC: Auth mode contracts.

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

/** Part of `window.hub`; see HubApi in ./index. */
export interface AuthApi {
  auth: {
    getState(): Promise<AuthState>
    choose(choice: AuthChoice): Promise<AuthState>
    reset(): Promise<AuthState>
    /** One-shot test call to Claude with the current auth mode. */
    ping(): Promise<PingResult>
  }
}

export const authChannels = {
  authGetState: 'auth:get-state',
  authChoose: 'auth:choose',
  authReset: 'auth:reset',
  authPing: 'auth:ping'
} as const
