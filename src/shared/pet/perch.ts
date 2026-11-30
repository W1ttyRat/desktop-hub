/**
 * Phase 34: perching on the top edge of other apps' windows. Pure and tested; the main process feeds it the window
 * list (rects only, in DIPs, top-most first) and moves the pet window to the returned seat. No titles, no names.
 */

export interface WinRect {
  /** Opaque handle, only used to follow the same window between polls. */
  id: number
  x: number
  y: number
  w: number
  h: number
  /** 0 = top-most. */
  z: number
  maximized: boolean
}

export interface Area {
  x: number
  y: number
  width: number
  height: number
}

export interface PerchOpts {
  /** Figure height in DIPs: the pet needs this much free screen above the edge (times `HEADROOM`). */
  figureH: number
}

/** Windows narrower than this are not worth sitting on. */
export const MIN_PERCH_W = 220
/** Keep clear of the rounded corner on the left and of the minimize / maximize / close buttons on the right. */
export const EDGE_LEFT = 36
export const EDGE_RIGHT = 160
/** A longer free stretch than this is needed to sit (the pet is ~this wide). */
export const MIN_SPAN = 60
/** Fraction of the figure that has to fit above the edge on screen. */
export const HEADROOM = 0.8
/** Window speed (DIPs per second) above which she holds on, and how long that may last before she falls. */
export const FAST_PX_S = 2000
export const HOLD_MS = 700

/** Free parts of the window's top edge: not under a window that is above it, between the corner and the buttons. */
export function freeSpans(win: WinRect, wins: readonly WinRect[]): Array<[number, number]> {
  let spans: Array<[number, number]> = [[win.x + EDGE_LEFT, win.x + win.w - EDGE_RIGHT]]
  if (spans[0][1] - spans[0][0] < MIN_SPAN) return []
  for (const o of wins) {
    if (o.id === win.id || o.z >= win.z) continue
    if (win.y < o.y || win.y >= o.y + o.h) continue // the edge line does not cross this window
    const a = o.x
    const b = o.x + o.w
    const next: Array<[number, number]> = []
    for (const [s, e] of spans) {
      if (b <= s || a >= e) next.push([s, e])
      else {
        if (a > s) next.push([s, a])
        if (b < e) next.push([b, e])
      }
    }
    spans = next
  }
  return spans.filter(([s, e]) => e - s >= MIN_SPAN)
}

/** Is the edge of `win` on a display with enough room above it for the figure? */
export function roomAbove(win: WinRect, areas: readonly Area[], opts: PerchOpts): boolean {
  const need = opts.figureH * HEADROOM
  return areas.some((a) => win.y - need >= a.y && win.y <= a.y + a.height - 40 && win.x < a.x + a.width && win.x + win.w > a.x)
}

export const canPerchOn = (win: WinRect, areas: readonly Area[], opts: PerchOpts): boolean =>
  !win.maximized && win.w >= MIN_PERCH_W && roomAbove(win, areas, opts)

/** Where she sits: window id and the axis position along the edge as an offset from the window's left side. */
export interface Perch {
  id: number
  offset: number
}

/** Where on the screen the perch is now (the seat: axis x, edge y), or null if it can no longer be used. */
export function seatOf(p: Perch, wins: readonly WinRect[], areas: readonly Area[], opts: PerchOpts): { x: number; y: number } | null {
  const win = wins.find((w) => w.id === p.id)
  if (!win || !canPerchOn(win, areas, opts)) return null
  const x = win.x + p.offset
  return freeSpans(win, wins).some(([s, e]) => x >= s && x <= e) ? { x, y: win.y } : null
}

/**
 * A new perch: a random window that can be sat on (never `avoidId`), a random free spot on its edge.
 * `r1` picks the window, `r2` the spot (both in [0,1)); `onlyId` restricts it to one window (a new spot on the
 * window she already sits on); null when nothing is usable.
 */
export function pickPerch(wins: readonly WinRect[], areas: readonly Area[], opts: PerchOpts, r1: number, r2: number, avoidId?: number, onlyId?: number): Perch | null {
  const usable = wins.filter((w) => w.id !== avoidId && (onlyId === undefined || w.id === onlyId) && canPerchOn(w, areas, opts) && freeSpans(w, wins).length > 0)
  if (usable.length === 0) return null
  const win = usable[Math.min(usable.length - 1, Math.floor(r1 * usable.length))]
  const spans = freeSpans(win, wins)
  const total = spans.reduce((n, [s, e]) => n + (e - s), 0)
  let at = r2 * total
  for (const [s, e] of spans) {
    if (at <= e - s) return { id: win.id, offset: Math.round(s + at - win.x) }
    at -= e - s
  }
  const [s, e] = spans[spans.length - 1]
  return { id: win.id, offset: Math.round((s + e) / 2 - win.x) }
}

export type FallReason = 'closed' | 'maximized' | 'moved' | 'covered'
export type RideResult = { kind: 'ride'; seat: { x: number; y: number }; holding: boolean } | { kind: 'fall'; reason: FallReason }

/**
 * Follows one window while she sits on it. Call `update` with each fresh window list: she rides along at the same
 * offset, holds on while the window moves fast, and falls when it keeps moving fast, goes away, is maximized or minimized
 * (a minimized window drops out of the list), or gets covered where she sits (she first tries another free spot).
 */
export class PerchRider {
  private last: { x: number; y: number; t: number } | null = null
  private fastMs = 0

  constructor(public perch: Perch) {}

  update(wins: readonly WinRect[], areas: readonly Area[], opts: PerchOpts, nowMs: number): RideResult {
    const win = wins.find((w) => w.id === this.perch.id)
    if (!win) return { kind: 'fall', reason: 'closed' }
    if (win.maximized) return { kind: 'fall', reason: 'maximized' }
    if (this.last) {
      const dt = Math.max(1, nowMs - this.last.t)
      const speed = (Math.hypot(win.x - this.last.x, win.y - this.last.y) / dt) * 1000
      this.fastMs = speed > FAST_PX_S ? this.fastMs + dt : Math.max(0, this.fastMs - dt)
    }
    this.last = { x: win.x, y: win.y, t: nowMs }
    if (this.fastMs > HOLD_MS) return { kind: 'fall', reason: 'moved' }
    let seat = seatOf(this.perch, wins, areas, opts)
    if (!seat) {
      // Covered (or pushed off screen): sit somewhere else on the same window if a free stretch is left.
      const spans = canPerchOn(win, areas, opts) ? freeSpans(win, wins) : []
      if (spans.length === 0) return { kind: 'fall', reason: 'covered' }
      const [s, e] = spans.reduce((best, sp) => (sp[1] - sp[0] > best[1] - best[0] ? sp : best))
      this.perch = { id: win.id, offset: Math.round((s + e) / 2 - win.x) }
      seat = { x: win.x + this.perch.offset, y: win.y }
    }
    return { kind: 'ride', seat, holding: this.fastMs > 0 }
  }
}
