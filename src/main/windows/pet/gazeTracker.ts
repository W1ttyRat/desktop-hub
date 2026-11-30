// Polls the global cursor while the pet is visible and tells the HUD where the mascot should look.
import { screen } from 'electron'
import { gazeFromCursor, quantizeGaze, sameGaze, type Gaze } from '@shared/pet/gaze'
import { IPC } from '@shared/ipc'
import type { PetState } from './state'

/** Cursor poll period (ms): ~20 Hz, only while the pet is visible. */
const GAZE_POLL_MS = 50

export function createGazeTracker(s: PetState): { start(): void; stop(): void } {
  let timer: ReturnType<typeof setInterval> | null = null
  let last: Gaze | null = null
  const poll = (): void => {
    const win = s.win
    if (!win || win.isDestroyed() || !win.isVisible()) return
    const g = quantizeGaze(gazeFromCursor(screen.getCursorScreenPoint(), win.getBounds()))
    if (sameGaze(last, g)) return // idle cursor: no IPC at all
    last = g
    s.toHud(IPC.petCursor, g)
  }
  return {
    start() {
      if (timer) return
      last = null
      timer = setInterval(poll, GAZE_POLL_MS)
    },
    stop() {
      if (!timer) return
      clearInterval(timer)
      timer = null
      last = null
      s.toHud(IPC.petCursor, null)
    }
  }
}
