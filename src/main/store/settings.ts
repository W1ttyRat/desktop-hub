import Store from 'electron-store'
import { THEMES, type AuthMode, type ThemeId } from '@shared/ipc'

export interface Settings {
  theme: ThemeId
  authMode: AuthMode | null
  /** API key encrypted with Electron safeStorage, base64. Never sent to the renderer. */
  encryptedApiKey: string | null
  localLoginWarningAcked: boolean
}

let store: Store<Settings> | null = null

export function settings(): Store<Settings> {
  if (!store) {
    store = new Store<Settings>({
      name: 'settings',
      defaults: {
        theme: 'violet-mint',
        authMode: null,
        encryptedApiKey: null,
        localLoginWarningAcked: false
      },
      schema: {
        theme: { type: 'string', enum: [...THEMES] },
        authMode: { type: ['string', 'null'], enum: ['api-key', 'local-login', null] },
        encryptedApiKey: { type: ['string', 'null'] },
        localLoginWarningAcked: { type: 'boolean' }
      }
    })
  }
  return store
}
