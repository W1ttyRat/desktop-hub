/**
 * Phase 34: what the desktop host (one PowerShell child, see src/main/desktop) tells main, plus the companion
 * settings and the nap rule. Pure and tested. Privacy: window rects and a playing flag only; the host never reads
 * window titles, process names or media titles, so none can appear here.
 */
import { inQuietHours, type QuietHours } from './tasks'
import type { Area, WinRect } from './perch'

/** Host → main, one JSON object per line. Rects are physical pixels, top-most window first. */
export type DesktopEvent =
  | { t: 'ready' }
  | { t: 'wins'; list: RawWin[] }
  | { t: 'media'; playing: boolean }
  | { t: 'error'; message: string }

export interface RawWin {
  id: number
  x: number
  y: number
  w: number
  h: number
  max: boolean
}

const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)

export function parseDesktopLine(line: string): DesktopEvent | null {
  let o: unknown
  try {
    o = JSON.parse(line)
  } catch {
    return null
  }
  if (typeof o !== 'object' || o === null) return null
  const r = o as Record<string, unknown>
  if (r.t === 'ready') return { t: 'ready' }
  if (r.t === 'media') return { t: 'media', playing: r.playing === true }
  if (r.t === 'error') return { t: 'error', message: typeof r.message === 'string' ? r.message.slice(0, 200) : 'error' }
  if (r.t === 'wins' && Array.isArray(r.list)) {
    const list: RawWin[] = []
    for (const e of r.list.slice(0, 200)) {
      if (typeof e !== 'object' || e === null) continue
      const w = e as Record<string, unknown>
      const id = int(w.id)
      const x = int(w.x)
      const y = int(w.y)
      const ww = int(w.w)
      const h = int(w.h)
      if (id === null || x === null || y === null || ww === null || h === null || ww <= 0 || h <= 0) continue
      list.push({ id, x, y, w: ww, h, max: w.max === true })
    }
    return { t: 'wins', list }
  }
  return null
}

/** `list` (top-most first, already converted to DIPs) as perch input. */
export const toWinRects = (list: ReadonlyArray<Omit<RawWin, 'max'> & { max: boolean }>): WinRect[] =>
  list.map((w, z) => ({ id: w.id, x: w.x, y: w.y, w: w.w, h: w.h, z, maximized: w.max }))

/** The top-most window covers a whole display (a full-screen app or video): the pet hides then. */
export function fullscreenOnTop(wins: readonly WinRect[], displays: readonly Area[]): boolean {
  const top = wins[0]
  if (!top || top.maximized) return false
  return displays.some((d) => top.x <= d.x + 1 && top.y <= d.y + 1 && top.x + top.w >= d.x + d.width - 1 && top.y + top.h >= d.y + d.height - 1)
}

export interface CompanionSettings {
  perch: boolean
  nap: boolean
  napMinutes: number
  dance: boolean
}

export const DEFAULT_COMPANION: CompanionSettings = { perch: true, nap: true, napMinutes: 10, dance: true }
export const NAP_MINUTES_RANGE = { min: 1, max: 120 } as const

export function sanitizeCompanion(raw: unknown): CompanionSettings {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const b = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d)
  const n = typeof r.napMinutes === 'number' && Number.isFinite(r.napMinutes) ? Math.round(r.napMinutes) : DEFAULT_COMPANION.napMinutes
  return {
    perch: b(r.perch, DEFAULT_COMPANION.perch),
    nap: b(r.nap, DEFAULT_COMPANION.nap),
    napMinutes: Math.min(NAP_MINUTES_RANGE.max, Math.max(NAP_MINUTES_RANGE.min, n)),
    dance: b(r.dance, DEFAULT_COMPANION.dance)
  }
}

/** During night quiet hours she dozes off after this much idle time instead of the configured minutes. */
export const NIGHT_NAP_S = 120

/** Should she lie down and nap now? `idleS` = seconds since the last keyboard / mouse input anywhere. */
export function shouldNap(s: CompanionSettings, idleS: number, minuteOfDay: number, quiet: QuietHours): boolean {
  if (!s.nap) return false
  if (idleS >= s.napMinutes * 60) return true
  return inQuietHours(quiet, minuteOfDay) && idleS >= NIGHT_NAP_S
}

/** Dance only while media plays, the toggle is on and calm mode is off. */
export const shouldDance = (s: CompanionSettings, mediaPlaying: boolean, calm: boolean): boolean => s.dance && mediaPlaying && !calm

/** A pose forced by main beats the pet's own, except that a stroll beats dancing: the dance resumes when it ends. */
export const forcedPoseWins = (forced: string, walking: boolean): boolean => !(walking && forced === 'dance')
