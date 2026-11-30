/**
 * Phase 62: relays the break offer / countdown between the HUD (which owns it) and the desktop pet, and times the end of
 * the countdown here, because the timers of a minimized HUD are slowed down.
 */
import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { BREAK_MINUTES_RANGE, NO_BREAK, isBreakAction, isBreakState, type BreakAction, type BreakState } from '@shared/pet/breaks'

/** Fire just after the end, so the HUD's clock check cannot be a few ms early. */
const ALARM_SLACK_MS = 50
const MAX_ALARM_MS = BREAK_MINUTES_RANGE.max * 60_000

export interface PetBreakDeps {
  fromHud(e: Electron.IpcMainEvent): boolean
  fromPet(e: Electron.IpcMainEvent): boolean
  toHud(e: BreakAction | 'alarm'): void
  toPet(state: BreakState): void
  showHud(): void
}

export function createPetBreak(deps: PetBreakDeps): { state(): BreakState; destroy(): void } {
  let state: BreakState = NO_BREAK
  let alarm: ReturnType<typeof setTimeout> | null = null
  const stopAlarm = (): void => {
    if (alarm) clearTimeout(alarm)
    alarm = null
  }
  ipcMain.on(IPC.petBreakState, (e, next: unknown) => {
    if (!deps.fromHud(e) || !isBreakState(next)) return
    state = next
    stopAlarm()
    if (next.phase === 'running') {
      const left = Math.min(MAX_ALARM_MS, Math.max(0, next.endsAt - Date.now()))
      alarm = setTimeout(() => deps.toHud('alarm'), left + ALARM_SLACK_MS)
    }
    deps.toPet(state)
  })
  ipcMain.on(IPC.petBreakAction, (e, action: unknown) => {
    if (!deps.fromPet(e) || !isBreakAction(action)) return
    if (action === 'play') deps.showHud() // the game is in the app window
    deps.toHud(action)
  })
  return { state: () => state, destroy: stopAlarm }
}
