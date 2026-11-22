import { join } from 'node:path'
import { app, safeStorage } from 'electron'
import type { AuthChoice, AuthMode, AuthState } from '@shared/ipc'
import { settings } from '../store/settings'
import { buildChildEnv } from './childEnv'

/** Compile-time flag: false in `build:public`, where mode (b) is rejected and its UI is not bundled. */
export const LOCAL_LOGIN_AVAILABLE: boolean = __ALLOW_LOCAL_LOGIN__

export function getAuthState(): AuthState {
  const s = settings()
  let mode = s.get('authMode')
  // A settings file from a flag-on build must not enable mode (b) in a flag-off build.
  if (mode === 'local-login' && !LOCAL_LOGIN_AVAILABLE) mode = null
  return {
    mode,
    hasKey: s.get('encryptedApiKey') !== null,
    localLoginAvailable: LOCAL_LOGIN_AVAILABLE,
    localLoginWarningAcked: s.get('localLoginWarningAcked')
  }
}

export function chooseAuth(choice: AuthChoice): AuthState {
  const s = settings()
  if (choice.mode === 'api-key') {
    const key = choice.apiKey.trim()
    if (key.length < 20) throw new Error('That does not look like an API key.')
    if (!safeStorage.isEncryptionAvailable()) throw new Error('OS encryption (safeStorage) is not available.')
    s.set('encryptedApiKey', safeStorage.encryptString(key).toString('base64'))
    s.set('authMode', 'api-key')
  } else {
    if (!LOCAL_LOGIN_AVAILABLE) throw new Error('Local login is not available in this build.')
    if (choice.acknowledgeWarning !== true) throw new Error('The personal-use warning must be acknowledged.')
    s.set('localLoginWarningAcked', true)
    s.set('authMode', 'local-login')
  }
  return getAuthState()
}

export function resetAuth(): AuthState {
  const s = settings()
  s.set('authMode', null)
  s.set('encryptedApiKey', null)
  return getAuthState()
}

function storedApiKey(): string | null {
  const enc = settings().get('encryptedApiKey')
  return enc ? safeStorage.decryptString(Buffer.from(enc, 'base64')) : null
}

/** The stored key for main-process direct API calls (persona). Never sent to the renderer. */
export function apiKeyForDirectCall(): string | null {
  return getAuthState().mode === 'api-key' ? storedApiKey() : null
}

/** Env for a Claude child process under the current auth mode. Throws if auth isn't set up. */
export function childEnvForCurrentAuth(): { mode: AuthMode; env: Record<string, string | undefined> } {
  const mode = getAuthState().mode
  if (!mode) throw new Error('Choose how to sign in first.')
  // Without the personal flag, mode (a) runs against a hub-owned config dir so a stored claude.ai login can't be used.
  const isolated = LOCAL_LOGIN_AVAILABLE ? undefined : join(app.getPath('userData'), 'claude-config')
  return { mode, env: buildChildEnv(mode, mode === 'api-key' ? storedApiKey() : null, process.env, isolated) }
}
