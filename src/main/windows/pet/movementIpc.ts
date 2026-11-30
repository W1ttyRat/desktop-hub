// IPC for how the pet moves on its own: the roam toggle, movement style, stroll requests and companion settings.
import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { isMoveStyle } from '@shared/mascot/zap'
import type { Companion } from '../companion'
import type { PetState } from './state'
import type { Stroll } from './stroll'
import type { ZapJump } from './zapJump'

export function registerMovementIpc(s: PetState, zap: ZapJump, stroll: Stroll, companion: Companion): void {
  ipcMain.on(IPC.petRoamFlag, (e, on: unknown) => {
    if (!s.fromHud(e)) return
    s.roam = on === true
    if (!s.roam) stroll.stop()
    s.toPet(IPC.petRoam, s.roam)
  })
  ipcMain.on(IPC.petMove, (e, m: unknown) => {
    if (!s.fromHud(e)) return
    const o = m as { style?: unknown; calm?: unknown } | null
    if (!o || !isMoveStyle(o.style)) return
    s.move = { style: o.style, calm: o.calm === true }
    if (s.move.style !== 'zap') zap.stop()
    companion.refresh()
  })
  ipcMain.on(IPC.petWalk, (e) => {
    if (!s.own(e) || zap.active() || stroll.walking() || !s.roam || s.options.locked || s.testing) return
    if (companion.onWalkRequest()) return
    stroll.start(companion.isBusy())
  })
  ipcMain.on(IPC.petCompanion, (e, c: unknown) => {
    if (s.fromHud(e)) companion.setSettings(c)
  })
}
