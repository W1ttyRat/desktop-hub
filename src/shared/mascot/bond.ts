/** Phase 72: the bond between the user and each character, the head-stroke detector and the pat effects. Pure and tested. */
import type { FxSpot } from './mood'

export const BOND_MAX = 1000
/** Points needed to reach each level; the index is the level. */
export const BOND_THRESHOLDS = [0, 100, 250, 500, 800] as const
export const BOND_NAMES = ['New', 'Familiar', 'Friend', 'Close', 'Inseparable'] as const

/** `game` is a mini-game won against the mascot. */
export const BOND_GAINS = { minute: 0.5, session: 8, pat: 3, game: 5 } as const
export type BondGain = keyof typeof BOND_GAINS

/** Pats count towards the bond at most this often (the reaction still plays every time). */
export const PAT_GAP_MS = 30_000
/** Nothing is lost for this long after the last time together. */
export const BOND_GRACE_MS = 24 * 3_600_000
export const BOND_DECAY_PER_DAY = 8

export interface BondEntry {
  points: number
  /** Last time together (ms since epoch). Decay is counted from here. */
  at: number
  /** Last pat that earned points. */
  patAt: number
}

export function sanitizeBond(raw: unknown, now: number): BondEntry {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const n = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  return {
    points: Math.min(BOND_MAX, Math.max(0, n(r.points, 0))),
    at: Math.min(now, n(r.at, now)),
    patAt: Math.min(now, n(r.patAt, 0))
  }
}

/** The points left at `now`: unchanged within the grace time, then slowly down to zero. */
export function bondPoints(e: BondEntry, now: number): number {
  const away = Math.max(0, now - e.at - BOND_GRACE_MS)
  return Math.max(0, e.points - (away / 86_400_000) * BOND_DECAY_PER_DAY)
}

export function addBond(e: BondEntry, gain: BondGain, now: number): BondEntry {
  const earns = gain !== 'pat' || now - e.patAt >= PAT_GAP_MS
  const points = Math.min(BOND_MAX, bondPoints(e, now) + (earns ? BOND_GAINS[gain] : 0))
  return { points, at: now, patAt: gain === 'pat' && earns ? now : e.patAt }
}

export function bondLevel(points: number): number {
  let level = 0
  while (level + 1 < BOND_THRESHOLDS.length && points >= BOND_THRESHOLDS[level + 1]) level++
  return level
}

export const isBondLevel = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < BOND_THRESHOLDS.length

/** The head is this top fraction of the character's height. */
export const HEAD_FRAC = 0.36

/** A stroke: this many changes of horizontal direction within the window, each after at least this much travel. */
export const STROKE = { turns: 2, windowMs: 1500, travelPx: 6, againMs: 1500 } as const

/** Fed with the pointer's x while it is pressed on the head; true each time a pat is complete. */
export class PatStroke {
  private edge: number | null = null
  private dir = 0
  private turns: number[] = []
  private lastPat = -Infinity

  move(x: number, now: number): boolean {
    if (this.edge === null) {
      this.edge = x
      return false
    }
    const d = x - this.edge
    if (this.dir !== 0 && Math.sign(d) === this.dir) this.edge = x // further the same way
    else if (Math.abs(d) >= STROKE.travelPx) {
      if (this.dir !== 0) this.turns.push(now)
      this.dir = Math.sign(d)
      this.edge = x
    }
    this.turns = this.turns.filter((t) => now - t <= STROKE.windowMs)
    if (this.turns.length < STROKE.turns || now - this.lastPat < STROKE.againMs) return false
    this.turns = []
    this.lastPat = now
    return true
  }
}

export const PAT_FX_S = 1.8

/** Extra effects after a head pat: none for a new bond, then more hearts, and sparkles from level 3. */
export function patFx(elapsed: number, level: number): FxSpot[] {
  const out: FxSpot[] = []
  if (elapsed < 0 || elapsed >= PAT_FX_S) return out
  const hearts = level * 2
  for (let i = 0; i < hearts; i++) {
    const k = (elapsed - i * 0.09) / 1
    if (k < 0 || k >= 1) continue
    const side = i % 2 === 0 ? 1 : -1
    out.push({ shape: 'heart', x: 0.48 + side * (0.2 + 0.05 * (i % 4)), y: 0.26 - k * 0.2, r: 0.022, alpha: Math.min(1, k * 5, (1 - k) * 2.5) })
  }
  if (level >= 3 && elapsed < 1.2) {
    const k = elapsed / 1.2
    for (const [i, x] of [0.2, 0.5, 0.8].entries()) {
      out.push({ shape: 'sparkle', x, y: (i === 1 ? 0.03 : 0.14) - k * 0.03, r: 0.022, alpha: Math.min(1, k * 5, (1 - k) * 2.5) })
    }
  }
  return out
}
