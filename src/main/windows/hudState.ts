/** Remembered HUD window bounds (phase 55): sanitize the stored value and keep the window reachable. Pure. */
import { clampRectPosition, type Rect } from './petPosition'

export interface HudState extends Rect {
  maximized: boolean
}

export const HUD_DEFAULT_SIZE = { width: 1280, height: 820 }
/** Height of the drag region; it has to stay on a screen or the frameless window cannot be moved. */
const TITLE_HEIGHT = 44

export function sanitizeHudState(raw: unknown): HudState | null {
  const r = raw as Partial<HudState> | null
  if (typeof r !== 'object' || r === null) return null
  if (![r.x, r.y, r.width, r.height].every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  return { x: r.x!, y: r.y!, width: r.width!, height: r.height!, maximized: r.maximized === true }
}

const overlapArea = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))

/** Size between the minimum and the nearest work area; moved back on screen if the title bar is mostly off it. */
export function restoreBounds(saved: Rect, min: { width: number; height: number }, workAreas: Rect[], primary: Rect): Rect {
  const areas = workAreas.length ? workAreas : [primary]
  const near = areas.reduce((best, d) => (overlapArea(saved, d) > overlapArea(saved, best) ? d : best), primary)
  const width = Math.round(Math.max(min.width, Math.min(saved.width, near.width)))
  const height = Math.round(Math.max(min.height, Math.min(saved.height, near.height)))
  const title = { x: saved.x, y: saved.y, width, height: TITLE_HEIGHT }
  const pos = clampRectPosition(title, areas, primary, { width, height })
  return { x: Math.round(pos.x), y: Math.round(pos.y), width, height }
}

/** Windows reports a frameless window a pixel or two off at fractional scaling; keeping those would grow it every launch. */
const ROUNDING = 3

export function settleBounds(reported: Rect, known: Rect): Rect {
  const keys = ['x', 'y', 'width', 'height'] as const
  return keys.every((k) => Math.abs(reported[k] - known[k]) <= ROUNDING) ? known : reported
}
