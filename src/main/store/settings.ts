import Store from 'electron-store'
import { DEFAULT_HOTKEY, type HotkeySettings } from '@shared/hotkey'
import { DEFAULT_PCNOTIFY, type PcNotifySettings } from '@shared/pcnotify'
import { DEFAULT_NOTIFY, type NotifySettings } from '@shared/tasks'
import { THEMES, type AuthMode, type ThemeId } from '@shared/ipc'

export interface Settings {
  theme: ThemeId
  authMode: AuthMode | null
  /** API key encrypted with Electron safeStorage, base64. Never sent to the renderer. */
  encryptedApiKey: string | null
  localLoginWarningAcked: boolean
  /** Last pet window top-left in screen DIPs; null = default corner. */
  petPosition: { x: number; y: number } | null
  /** Global quick-prompt hotkey. */
  hotkey: HotkeySettings
  /** Toast settings (phase 15); always read through `sanitizeNotify`. */
  notify: NotifySettings
  /** PC-notification reactions (phase 16); always read through `sanitizePcNotify`. */
  pcNotify: PcNotifySettings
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
        localLoginWarningAcked: false,
        petPosition: null,
        hotkey: DEFAULT_HOTKEY,
        notify: DEFAULT_NOTIFY,
        pcNotify: DEFAULT_PCNOTIFY
      },
      schema: {
        theme: { type: 'string', enum: [...THEMES] },
        authMode: { type: ['string', 'null'], enum: ['api-key', 'local-login', null] },
        encryptedApiKey: { type: ['string', 'null'] },
        localLoginWarningAcked: { type: 'boolean' },
        petPosition: {
          type: ['object', 'null'],
          properties: { x: { type: 'number' }, y: { type: 'number' } },
          required: ['x', 'y']
        },
        hotkey: {
          type: 'object',
          properties: { enabled: { type: 'boolean' }, accelerator: { type: 'string' } },
          required: ['enabled', 'accelerator']
        },
        notify: { type: 'object' },
        pcNotify: { type: 'object' }
      }
    })
  }
  return store
}
