/** Global quick-prompt hotkey: contracts + pure helpers (accelerator parsing/capture). */
export interface HotkeySettings {
  enabled: boolean
  /** Electron accelerator, e.g. `Ctrl+Alt+Space`. */
  accelerator: string
}

export const DEFAULT_HOTKEY: HotkeySettings = { enabled: true, accelerator: 'Ctrl+Alt+H' }

/** What the settings say plus whether the OS actually granted the shortcut. */
export interface HotkeyState extends HotkeySettings {
  registered: boolean
  /** Why it is not registered (invalid, taken by another app), or null. */
  error: string | null
}

export interface QuickPromptRequest {
  /** Project folder (must be one the scanner lists). */
  path: string
  text: string
}

const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Super'] as const
const NAMED_KEYS = ['Space', 'Tab', 'Enter', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Up', 'Down', 'Left', 'Right']

function isKey(k: string): boolean {
  return /^[A-Z0-9]$/.test(k) || /^F([1-9]|1\d|2[0-4])$/.test(k) || NAMED_KEYS.includes(k)
}

function modifierName(p: string): (typeof MODIFIERS)[number] | null {
  if (/^(ctrl|control|commandorcontrol|cmdorctrl)$/i.test(p)) return 'Ctrl'
  if (/^alt$/i.test(p)) return 'Alt'
  if (/^shift$/i.test(p)) return 'Shift'
  if (/^(super|meta|win|windows)$/i.test(p)) return 'Super'
  return null
}

/** Normalised accelerator, or an error. Needs ≥1 modifier and exactly one key (so typing never triggers it). */
export function parseAccelerator(raw: unknown): { ok: true; accelerator: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, error: 'Press a key combination.' }
  const mods = new Set<string>()
  let key = ''
  for (const p of raw.split('+').map((s) => s.trim())) {
    const m = modifierName(p)
    if (m) mods.add(m)
    else if (!key) key = p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1)
    else return { ok: false, error: 'Use modifiers plus a single key.' }
  }
  if (mods.size === 0) return { ok: false, error: 'Add at least one modifier (Ctrl, Alt, Shift).' }
  if (!isKey(key)) return { ok: false, error: `"${key || '?'}" is not a usable key.` }
  return { ok: true, accelerator: [...MODIFIERS.filter((m) => mods.has(m)), key].join('+') }
}

interface KeyEventLike {
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

/** Accelerator for a keydown, or null while only modifiers are held / key unsupported / no modifier. */
export function acceleratorFromEvent(e: KeyEventLike): string | null {
  let key: string | null = null
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3)
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5)
  else if (/^F\d{1,2}$/.test(e.code)) key = e.code
  else {
    const map: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }
    const k = map[e.code] ?? e.code
    if (NAMED_KEYS.includes(k)) key = k
  }
  if (!key) return null
  const parts = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean) as string[]
  const r = parseAccelerator([...parts, key].join('+'))
  return r.ok ? r.accelerator : null
}

/** Validate untrusted settings from IPC/store. */
export function sanitizeHotkey(v: unknown): HotkeySettings {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const parsed = parseAccelerator(o.accelerator)
  return {
    enabled: typeof o.enabled === 'boolean' ? o.enabled : DEFAULT_HOTKEY.enabled,
    accelerator: parsed.ok ? parsed.accelerator : DEFAULT_HOTKEY.accelerator
  }
}
