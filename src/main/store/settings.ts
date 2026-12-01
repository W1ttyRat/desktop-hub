import Store from 'electron-store'
import { DEFAULT_APPEARANCE, type Appearance } from '@shared/ui/appearance'
import { DEFAULT_HOTKEY, type HotkeySettings } from '@shared/ui/hotkey'
import { DEFAULT_PHONE, type PhoneResult, type PhoneSettings } from '@shared/notifications/phone'
import { DEFAULT_PCNOTIFY, type PcNotifySettings } from '@shared/notifications/pcnotify'
import { DEFAULT_REPORT, type Report, type ReportSettings } from '@shared/notifications/report'
import { DEFAULT_ROUTINES, type Briefing, type RoutineSettings } from '@shared/notifications/routines'
import { DEFAULT_NOTIFY, type NotifySettings } from '@shared/notifications/tasks'
import { DEFAULT_OUTSIDE, type OutsideSettings } from '@shared/notifications/outside'
import { THEMES, type AuthMode, type ThemeId } from '@shared/ipc'
import { LEGACY_THEME_IDS, migrateThemeId } from '@shared/ui/theme'
import { isExistingInstall } from '@shared/ui/firstRun'
import { DEFAULT_CLOUD, type CloudSettings } from '@shared/voice/cloud'

export interface Settings {
  theme: ThemeId | (typeof LEGACY_THEME_IDS)[number]
  /** Look settings (phase 55); always read through `sanitizeAppearance`. */
  appearance: Appearance
  /** Last HUD window bounds; always read through `sanitizeHudState`. */
  hudWindow: { x: number; y: number; width: number; height: number; maximized: boolean } | null
  authMode: AuthMode | null
  /** First-run setup finished or skipped. Not in the defaults: the first read decides (see `settings`). */
  firstRunDone?: boolean
  /** Phase 69: new sessions get their own branch and worktree unless unchecked. */
  worktreeDefault: boolean
  /** API key encrypted with Electron safeStorage, base64. Never sent to the renderer. */
  encryptedApiKey: string | null
  localLoginWarningAcked: boolean
  /** Last pet window top-left in screen DIPs and the window edge it was saved with; null = default corner. */
  petPosition: { x: number; y: number; size?: number } | null
  /** Global quick-prompt hotkey. */
  hotkey: HotkeySettings
  /** Toast settings (phase 15); always read through `sanitizeNotify`. */
  notify: NotifySettings
  /** Claude sessions outside the hub (phase 70); always read through `sanitizeOutside`. */
  outside: OutsideSettings
  /** Script path of the hub's installed hook, so a moved one is still recognised as its own. */
  outsideHookScript: string | null
  /** PC-notification reactions (phase 16); always read through `sanitizePcNotify`. */
  pcNotify: PcNotifySettings
  /** Scheduled routines (phase 17); always read through `sanitizeRoutines`. */
  routines: RoutineSettings
  /** The last morning briefing (git subjects only), shown on Home. */
  routinesLast: Briefing | null
  /** Attention report (phase 21); always read through `sanitizeReport`. */
  report: ReportSettings
  /** The last report with notification text stripped (the full one is memory only). */
  reportLast: Report | null
  /** Phone notifications (phase 28); always read through `sanitizePhone`. */
  phone: PhoneSettings
  /** ntfy topic encrypted with safeStorage, base64. Never sent to the renderer or logged. */
  phoneTopic: string | null
  phoneLast: PhoneResult | null
  /** Cloud voices; always read through `sanitizeCloud`. */
  cloudVoice: CloudSettings
  /** Fish Audio API key encrypted with safeStorage, base64. Never sent to the renderer or logged. */
  encryptedFishKey: string | null
}

let store: Store<Settings> | null = null

export function settings(): Store<Settings> {
  if (!store) {
    store = new Store<Settings>({
      name: 'settings',
      defaults: {
        theme: 'steel-amber',
        appearance: DEFAULT_APPEARANCE,
        hudWindow: null,
        authMode: null,
        worktreeDefault: false,
        encryptedApiKey: null,
        localLoginWarningAcked: false,
        petPosition: null,
        hotkey: DEFAULT_HOTKEY,
        notify: DEFAULT_NOTIFY,
        outside: DEFAULT_OUTSIDE,
        outsideHookScript: null,
        pcNotify: DEFAULT_PCNOTIFY,
        routines: DEFAULT_ROUTINES,
        routinesLast: null,
        report: DEFAULT_REPORT,
        reportLast: null,
        phone: DEFAULT_PHONE,
        phoneTopic: null,
        phoneLast: null,
        cloudVoice: DEFAULT_CLOUD,
        encryptedFishKey: null
      },
      schema: {
        // Old ids stay valid in the schema so a stored one loads; `migrateStoredTheme` rewrites it.
        theme: { type: 'string', enum: [...THEMES, ...LEGACY_THEME_IDS] },
        appearance: { type: 'object' },
        hudWindow: { type: ['object', 'null'] },
        authMode: { type: ['string', 'null'], enum: ['api-key', 'local-login', null] },
        firstRunDone: { type: 'boolean' },
        worktreeDefault: { type: 'boolean' },
        encryptedApiKey: { type: ['string', 'null'] },
        localLoginWarningAcked: { type: 'boolean' },
        petPosition: {
          type: ['object', 'null'],
          properties: { x: { type: 'number' }, y: { type: 'number' }, size: { type: 'number' } },
          required: ['x', 'y']
        },
        hotkey: {
          type: 'object',
          properties: { enabled: { type: 'boolean' }, accelerator: { type: 'string' } },
          required: ['enabled', 'accelerator']
        },
        notify: { type: 'object' },
        outside: { type: 'object' },
        outsideHookScript: { type: ['string', 'null'] },
        pcNotify: { type: 'object' },
        routines: { type: 'object' },
        routinesLast: { type: ['object', 'null'] },
        report: { type: 'object' },
        reportLast: { type: ['object', 'null'] },
        phone: { type: 'object' },
        phoneTopic: { type: ['string', 'null'] },
        phoneLast: { type: ['object', 'null'] },
        cloudVoice: { type: 'object' },
        encryptedFishKey: { type: ['string', 'null'] }
      }
    })
    // An install from before the setup existed counts as done; a fresh one gets the setup.
    if (!store.has('firstRunDone')) store.set('firstRunDone', isExistingInstall(store.store))
  }
  return store
}

/** Read the theme, rewriting a pre-phase-38 id to its new name in the store. */
export function migrateStoredTheme(): ThemeId {
  const raw = settings().get('theme')
  const id = migrateThemeId(raw)
  if (id !== raw) settings().set('theme', id)
  return id
}
