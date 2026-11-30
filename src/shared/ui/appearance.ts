/** Look settings (phase 55): UI scale, text sizes, fonts, density, accent. Pure clamp/sanitize; shared by main and renderer. */

export const UI_SCALE = { min: 75, max: 175, step: 5, keyStep: 10, def: 100 } as const
export const CHAT_SIZE = { min: 11, max: 22, def: 14 } as const
export const CODE_SIZE = { min: 10, max: 22, def: 13 } as const

export const DENSITIES = ['compact', 'normal', 'roomy'] as const
export type Density = (typeof DENSITIES)[number]

/** Bundled or Windows system fonts only. `css: null` keeps the stylesheet default. */
export const UI_FONTS = [
  { id: 'default', label: 'Theme default', css: null },
  { id: 'plex', label: 'IBM Plex Sans', css: "'IBM Plex Sans', 'Segoe UI', sans-serif" },
  { id: 'chakra', label: 'Chakra Petch', css: "'Chakra Petch', 'Segoe UI', sans-serif" },
  { id: 'segoe', label: 'Segoe UI', css: "'Segoe UI', system-ui, sans-serif" },
  { id: 'verdana', label: 'Verdana', css: 'Verdana, sans-serif' },
  { id: 'georgia', label: 'Georgia', css: 'Georgia, serif' }
] as const
export const CODE_FONTS = [
  { id: 'default', label: 'Default', css: null },
  { id: 'jetbrains', label: 'JetBrains Mono', css: "'JetBrains Mono', Consolas, monospace" },
  { id: 'consolas', label: 'Consolas', css: 'Consolas, monospace' },
  { id: 'cascadia', label: 'Cascadia Mono', css: "'Cascadia Mono', Consolas, monospace" },
  { id: 'courier', label: 'Courier New', css: "'Courier New', monospace" }
] as const
export type UiFontId = (typeof UI_FONTS)[number]['id']
export type CodeFontId = (typeof CODE_FONTS)[number]['id']

export interface Appearance {
  /** Percent; applied as the HUD window's Electron zoom factor. */
  uiScale: number
  /** Chat and code / terminal text size, in px before the UI scale. */
  chatSize: number
  codeSize: number
  uiFont: UiFontId
  codeFont: CodeFontId
  density: Density
  /** `#rrggbb` replacing the theme's accent, or null for the theme's own. */
  accent: string | null
}

export const DEFAULT_APPEARANCE: Appearance = {
  uiScale: UI_SCALE.def,
  chatSize: CHAT_SIZE.def,
  codeSize: CODE_SIZE.def,
  uiFont: 'default',
  codeFont: 'default',
  density: 'normal',
  accent: null
}

const clampNum = (v: unknown, r: { min: number; max: number; def: number }, step = 1): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, Math.round(v / step) * step)) : r.def

const oneOf = <T extends string>(v: unknown, ids: readonly T[], def: T): T => (ids.includes(v as T) ? (v as T) : def)

export const parseHex = (v: unknown): string | null =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null

/** Any stored or received value to a valid, clamped appearance. */
export function sanitizeAppearance(raw: unknown): Appearance {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Appearance, unknown>>
  return {
    uiScale: clampNum(r.uiScale, UI_SCALE, UI_SCALE.step),
    chatSize: clampNum(r.chatSize, CHAT_SIZE),
    codeSize: clampNum(r.codeSize, CODE_SIZE),
    uiFont: oneOf<UiFontId>(r.uiFont, UI_FONTS.map((f) => f.id), 'default'),
    codeFont: oneOf<CodeFontId>(r.codeFont, CODE_FONTS.map((f) => f.id), 'default'),
    density: oneOf<Density>(r.density, DENSITIES, 'normal'),
    accent: parseHex(r.accent)
  }
}

/** Contrast the accent must reach against the theme's panel colour (WCAG AA for text). */
export const MIN_CONTRAST = 4.5

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

/** The chosen accent, mixed toward white or black (whichever reads on `bg`) until it is readable there. */
export function readableAccent(accent: string, bg: string): string {
  const target = contrast('#ffffff', bg) >= contrast('#000000', bg) ? 255 : 0
  const from = channels(accent)
  for (let i = 0; i <= 20; i++) {
    const hex = '#' + from.map((c) => Math.round(c + ((target - c) * i) / 20).toString(16).padStart(2, '0')).join('')
    if (contrast(hex, bg) >= MIN_CONTRAST) return hex
  }
  return target ? '#ffffff' : '#000000'
}

export type ZoomAction = 'in' | 'out' | 'reset' | 'reset-all'

export interface KeyInput {
  key: string
  code: string
  control: boolean
  meta: boolean
  alt: boolean
  shift: boolean
}

/**
 * Ctrl+plus / minus / 0 scale the UI; Ctrl+Shift+0 restores every appearance default.
 * The shifted zero is matched by key code because Shift+0 types "=" on some layouts (Estonian).
 */
export function zoomShortcut(i: KeyInput): ZoomAction | null {
  if (!(i.control || i.meta) || i.alt) return null
  const zero = i.code === 'Digit0' || i.code === 'Numpad0'
  if (i.shift && zero) return 'reset-all'
  if (i.code === 'NumpadAdd' || i.key === '+' || i.key === '=') return 'in'
  if (i.code === 'NumpadSubtract' || i.key === '-' || i.key === '_') return 'out'
  return zero ? 'reset' : null
}

export function applyZoomAction(a: Appearance, action: ZoomAction): Appearance {
  if (action === 'reset-all') return { ...DEFAULT_APPEARANCE }
  const uiScale = action === 'reset' ? UI_SCALE.def : a.uiScale + (action === 'in' ? UI_SCALE.keyStep : -UI_SCALE.keyStep)
  return sanitizeAppearance({ ...a, uiScale })
}

/** Window minimum: the usual 900x600, raised at large scales so at least 700x440 CSS px stay, never past the work area. */
export function minWindowSize(uiScale: number, work: { width: number; height: number }): { width: number; height: number } {
  const z = uiScale / 100
  return {
    width: Math.min(Math.max(900, Math.round(700 * z)), work.width),
    height: Math.min(Math.max(600, Math.round(440 * z)), work.height)
  }
}
