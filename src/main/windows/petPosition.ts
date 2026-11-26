export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Fraction of the pet window that must lie inside some display for it to count as visible. */
const MIN_VISIBLE = 0.5

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** Default spot: bottom-right of the primary work area. */
export function defaultPetPosition(primary: Rect, size: number): { x: number; y: number } {
  return { x: primary.x + primary.width - size - 24, y: primary.y + primary.height - size - 24 }
}

/**
 * Keeps a saved position visible: unchanged if enough of the rect is on any display, otherwise moved so that `fit`
 * (default: the rect itself) is inside the nearest work area (e.g. after a monitor was unplugged or the resolution changed).
 */
export function clampRectPosition(
  win: Rect,
  workAreas: Rect[],
  primary: Rect,
  fit: { width: number; height: number } = win
): { x: number; y: number } {
  const visible = workAreas.reduce((sum, d) => sum + overlap(win, d), 0)
  if (visible >= win.width * win.height * MIN_VISIBLE) return { x: win.x, y: win.y }
  const areas = workAreas.length ? workAreas : [primary]
  const cx = win.x + fit.width / 2
  const cy = win.y + fit.height / 2
  const dist = (d: Rect): number => {
    const dx = Math.max(d.x - cx, 0, cx - (d.x + d.width))
    const dy = Math.max(d.y - cy, 0, cy - (d.y + d.height))
    return dx * dx + dy * dy
  }
  const near = areas.reduce((best, d) => (dist(d) < dist(best) ? d : best))
  return {
    x: Math.round(Math.min(Math.max(win.x, near.x), near.x + Math.max(0, near.width - fit.width))),
    y: Math.round(Math.min(Math.max(win.y, near.y), near.y + Math.max(0, near.height - fit.height)))
  }
}

export function clampPetPosition(
  pos: { x: number; y: number },
  size: number,
  workAreas: Rect[],
  primary: Rect
): { x: number; y: number } {
  if (workAreas.length === 0) return defaultPetPosition(primary, size)
  return clampRectPosition({ x: pos.x, y: pos.y, width: size, height: size }, workAreas, primary)
}

/** Pet window edge before phase 58: positions saved without a size were made with it. */
export const LEGACY_PET_SIZE = 360

/** A saved top-left for a window of another size, moved so the feet (bottom centre) stay where they were. */
export function reanchorPet(saved: { x: number; y: number; size?: number }, size: number): { x: number; y: number } {
  const old = saved.size ?? LEGACY_PET_SIZE
  return { x: Math.round(saved.x + (old - size) / 2), y: Math.round(saved.y + old - size) }
}

/** Longest single stroll along the desktop edge, in px. */
export const STROLL_MAX = 420
const STROLL_MIN = 120

/**
 * Where the pet strolls next (phase 27): same height, a new x within the work area it currently sits on, 120..420 px away,
 * turning around at a wall. `r1` picks the direction, `r2` the distance (both in [0,1)). `stride` scales the distance
 * with the pet's size.
 */
export function strollTarget(
  pos: { x: number; y: number },
  size: number,
  workAreas: Rect[],
  primary: Rect,
  r1: number,
  r2: number,
  stride = 1
): { x: number; y: number } {
  const win: Rect = { x: pos.x, y: pos.y, width: size, height: size }
  const area = workAreas.reduce<Rect>((best, d) => (overlap(win, d) > overlap(win, best) ? d : best), workAreas[0] ?? primary)
  const lo = area.x
  const hi = area.x + Math.max(0, area.width - size)
  const dist = (STROLL_MIN + r2 * (STROLL_MAX - STROLL_MIN)) * stride
  let dir = r1 < 0.5 ? -1 : 1
  if (pos.x + dir * dist > hi || pos.x + dir * dist < lo) dir = -dir
  const x = Math.round(Math.min(hi, Math.max(lo, pos.x + dir * dist)))
  return { x, y: pos.y }
}
