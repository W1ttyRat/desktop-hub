/** Pet-mode eye tracking: maps the global cursor to the mascot's gaze. Pure; units are DIPs (Electron screen coords). */

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Distance (DIP) from the pet centre at which the eyes are turned all the way. */
export const GAZE_REACH = 400

export interface Gaze {
  /** Each in [-1, 1]. */
  x: number
  y: number
  /** Distance from the pet centre in units of GAZE_REACH (not clamped). */
  dist: number
}

const clamp1 = (n: number): number => Math.max(-1, Math.min(1, n))

/**
 * `cursor` and `bounds` are both in DIPs of the same virtual screen, so this stays correct across monitors with
 * different scale factors (Electron's getCursorScreenPoint and window bounds are both DIPs).
 */
export function gazeFromCursor(cursor: { x: number; y: number }, bounds: Rect, reach = GAZE_REACH): Gaze {
  const dx = (cursor.x - (bounds.x + bounds.width / 2)) / reach
  const dy = (cursor.y - (bounds.y + bounds.height / 2)) / reach
  return { x: clamp1(dx), y: clamp1(dy), dist: Math.hypot(dx, dy) }
}

/** Round to 2 decimals so tiny cursor jitter does not produce IPC traffic. */
export const quantizeGaze = (g: Gaze): Gaze => ({
  x: Math.round(g.x * 100) / 100,
  y: Math.round(g.y * 100) / 100,
  dist: Math.round(g.dist * 100) / 100
})

export const sameGaze = (a: Gaze | null, b: Gaze): boolean => !!a && a.x === b.x && a.y === b.y && a.dist === b.dist
