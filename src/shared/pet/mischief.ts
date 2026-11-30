/** Phase 72: mischief mode: when the desktop pet may play a prank, which one, and where it stands. Pure and tested. */
import type { Area, WinRect } from './perch'

export type Prank = 'cursor' | 'hide' | 'nudge'
export const PRANKS: readonly Prank[] = ['cursor', 'hide', 'nudge']

/**
 * "Never during typing" without reading any key: nothing at all (keyboard or mouse) for this long. Above the longer
 * limit nobody is there to see it.
 */
export const QUIET_S = 3
export const AWAY_S = 90
export const GAP_MS = { min: 4 * 60_000, max: 12 * 60_000 }
/** How far the cursor is dragged, in DIPs, and for how long. */
export const TUG = { dx: 110, ms: 450 }
export const NUDGE_PX = 16
export const HIDE_MS = 6000

export interface MischiefState {
  enabled: boolean
  calm: boolean
  /** Standing or sitting, not dragged, flying or asleep. */
  atRest: boolean
  /** The pet window is shown, on top and not locked. */
  free: boolean
  fullscreen: boolean
  watching: boolean
  /** Seconds since the last keyboard or mouse input anywhere. */
  idleS: number
}

export const mayMischief = (s: MischiefState): boolean =>
  s.enabled && !s.calm && s.atRest && s.free && !s.fullscreen && !s.watching && s.idleS >= QUIET_S && s.idleS < AWAY_S

export const mischiefGap = (rand: number): number => GAP_MS.min + rand * (GAP_MS.max - GAP_MS.min)

type Pt = { x: number; y: number }

const within = (p: Pt, a: Area): boolean => p.x >= a.x && p.x < a.x + a.width && p.y >= a.y && p.y < a.y + a.height

export interface CursorPlan {
  /** Pet window top-left next to the cursor. */
  pet: Pt
  /** Which way the cursor is pulled. */
  dir: 1 | -1
}

/** Stand beside the cursor, on the side with room, and pull it that way. `size` is the square pet window. */
export function planCursor(cursor: Pt, size: number, areas: readonly Area[]): CursorPlan | null {
  const a = areas.find((x) => within(cursor, x))
  if (!a) return null
  const dir: 1 | -1 = cursor.x + size * 0.7 + TUG.dx <= a.x + a.width ? 1 : -1
  const x = cursor.x - size / 2 + dir * size * 0.3
  const y = Math.min(a.y + a.height - size, Math.max(a.y, cursor.y - size * 0.55))
  return { pet: { x, y }, dir }
}

export interface WindowPlan {
  id: number
  /** Pet window top-left, centred on one of the window's side edges. */
  pet: Pt
  /** Pointing away from the window. */
  dir: 1 | -1
}

/**
 * The top-most ordinary window with a side edge where the pet has room and no higher window (maximized ones included)
 * overlaps its square: otherwise the prank could not be seen, and hiding could make the pet vanish completely.
 */
export function planWindow(wins: readonly WinRect[], size: number, areas: readonly Area[], rand: number): WindowPlan | null {
  const sides: (1 | -1)[] = rand < 0.5 ? [-1, 1] : [1, -1]
  for (const w of wins) {
    if (w.maximized || w.w < size || w.h < size) continue
    const y = w.y + w.h - size
    for (const dir of sides) {
      const edge = dir === 1 ? w.x + w.w : w.x
      const x = edge - size / 2
      if (!areas.some((a) => x >= a.x && x + size <= a.x + a.width && y >= a.y && y + size <= a.y + a.height)) continue
      if (wins.some((o) => o.z < w.z && o.x < x + size && o.x + o.w > x && o.y < y + size && o.y + o.h > y)) continue
      return { id: w.id, pet: { x, y }, dir }
    }
  }
  return null
}
