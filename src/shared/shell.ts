/** Shell layout (phase 56): sizes, sides, collapsed areas and the Home rail. Pure clamp/sanitize; shared by main and renderer. */

/** Every adjustable size, in CSS px. CSS reads them as `--sz-<key>` and may cap them further on a small window. */
export const SIZES = {
  scripts: { min: 160, max: 420, def: 240 },
  terminal: { min: 160, max: 900, def: 380 },
  chatTerm: { min: 100, max: 700, def: 240 },
  sessionList: { min: 120, max: 900, def: 340 },
  gitDiff: { min: 100, max: 900, def: 260 },
  toolBody: { min: 80, max: 900, def: 240 },
  permBody: { min: 60, max: 600, def: 180 },
  switcherW: { min: 280, max: 640, def: 380 },
  switcherH: { min: 140, max: 800, def: 320 },
  drawer: { min: 300, max: 900, def: 460 },
  dialog: { min: 420, max: 1200, def: 640 }
} as const
export type SizeKey = keyof typeof SIZES
export const SIZE_KEYS = Object.keys(SIZES) as SizeKey[]

export const SIDE_DEFAULTS = { nav: 'left', scripts: 'left', drawer: 'right' } as const
export type SideKey = keyof typeof SIDE_DEFAULTS
export type Side = 'left' | 'right'

export const COLLAPSE_KEYS = ['scripts'] as const
export type CollapseKey = (typeof COLLAPSE_KEYS)[number]

/** Home rail sections, in their default order. */
export const HOME_SECTIONS = [
  'projects', 'dashboard', 'scratch', 'prompt', 'alerts', 'report', 'usage', 'stats', 'routines', 'mascot', 'games', 'appearance', 'settings'
] as const
export type HomeSection = (typeof HOME_SECTIONS)[number]
/** Never hidden: they hold the way back. */
export const ALWAYS_SHOWN: readonly HomeSection[] = ['appearance', 'settings']

export interface NavPrefs {
  order: HomeSection[]
  hidden: HomeSection[]
}

export interface ShellPrefs {
  sizes: Record<SizeKey, number>
  sides: Record<SideKey, Side>
  collapsed: Record<CollapseKey, boolean>
  nav: NavPrefs
}

export function defaultShell(): ShellPrefs {
  return {
    sizes: Object.fromEntries(SIZE_KEYS.map((k) => [k, SIZES[k].def])) as Record<SizeKey, number>,
    sides: { ...SIDE_DEFAULTS },
    collapsed: { scripts: false },
    nav: { order: [...HOME_SECTIONS], hidden: [] }
  }
}

export function clampSize(key: SizeKey, v: unknown): number {
  const r = SIZES[key]
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, Math.round(v))) : r.def
}

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {})

const sections = (v: unknown): HomeSection[] =>
  Array.isArray(v) ? [...new Set(v.filter((s): s is HomeSection => HOME_SECTIONS.includes(s as HomeSection)))] : []

/** Every section exactly once: unknown ones are dropped, ones added since the save go after their default neighbour. */
function sanitizeOrder(raw: unknown): HomeSection[] {
  const order = sections(raw)
  HOME_SECTIONS.forEach((id, i) => {
    if (order.includes(id)) return
    const before = HOME_SECTIONS[i - 1]
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id)
  })
  return order
}

/** Any stored or received value to valid shell preferences. */
export function sanitizeShell(raw: unknown): ShellPrefs {
  const r = obj(raw)
  const sizes = obj(r.sizes)
  const sides = obj(r.sides)
  const collapsed = obj(r.collapsed)
  const nav = obj(r.nav)
  const d = defaultShell()
  for (const k of SIZE_KEYS) d.sizes[k] = clampSize(k, sizes[k])
  for (const k of Object.keys(SIDE_DEFAULTS) as SideKey[]) {
    const v = sides[k]
    if (v === 'left' || v === 'right') d.sides[k] = v
  }
  for (const k of COLLAPSE_KEYS) d.collapsed[k] = collapsed[k] === true
  d.nav = { order: sanitizeOrder(nav.order), hidden: sections(nav.hidden).filter((s) => !ALWAYS_SHOWN.includes(s)) }
  return d
}

/** The rail as drawn: saved order without the hidden sections. */
export const shownSections = (nav: NavPrefs): HomeSection[] => nav.order.filter((s) => !nav.hidden.includes(s))

/** Move a section to position `to` in the saved order (clamped). */
export function moveSection(nav: NavPrefs, id: HomeSection, to: number): NavPrefs {
  if (!nav.order.includes(id)) return nav
  const order = nav.order.filter((s) => s !== id)
  order.splice(Math.min(order.length, Math.max(0, to)), 0, id)
  return { ...nav, order }
}

export function setSectionHidden(nav: NavPrefs, id: HomeSection, hide: boolean): NavPrefs {
  const hidden = nav.hidden.filter((s) => s !== id)
  if (hide && !ALWAYS_SHOWN.includes(id)) hidden.push(id)
  return { ...nav, hidden }
}

export const KEY_STEP = 16
export const KEY_STEP_BIG = 64

/**
 * New size for a key pressed on a splitter, or null when the key is not the splitter's.
 * `grow` is +1 when moving right / down makes the area bigger, -1 when it makes it smaller. Enter resets.
 */
export function keySize(key: SizeKey, current: number, press: string, axis: 'x' | 'y', grow: 1 | -1, shift: boolean): number | null {
  const [back, fwd] = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
  const step = (shift ? KEY_STEP_BIG : KEY_STEP) * grow
  if (press === fwd) return clampSize(key, current + step)
  if (press === back) return clampSize(key, current - step)
  if (press === 'Home') return SIZES[key].min
  if (press === 'End') return SIZES[key].max
  return press === 'Enter' ? SIZES[key].def : null
}

/** Ctrl+` toggles the terminal drawer of a session (matched by key code, so any keyboard layout works). */
export function isTerminalShortcut(i: { code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): boolean {
  return (i.ctrlKey || i.metaKey) && !i.altKey && !i.shiftKey && i.code === 'Backquote'
}

/** Ctrl+Shift+9 restores the whole layout (matched by key code, like the appearance reset on Ctrl+Shift+0). */
export function isLayoutResetShortcut(i: { code: string; control: boolean; meta: boolean; alt: boolean; shift: boolean }): boolean {
  return (i.control || i.meta) && i.shift && !i.alt && (i.code === 'Digit9' || i.code === 'Numpad9')
}
