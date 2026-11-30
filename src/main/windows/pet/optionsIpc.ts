// IPC for the pet options (phase 58): opacity, lock, monitor and the monitor list.
import { ipcMain, screen } from 'electron'
import { IPC } from '@shared/ipc'
import { sanitizePetOptions, type PetDisplay } from '@shared/mascot/petOptions'
import { settings } from '../../store/settings'
import type { Companion } from '../companion'
import { defaultPetPosition } from '../petPosition'
import { centreIn, preferredArea } from './screenSpot'
import type { PetState } from './state'
import type { Stroll } from './stroll'
import { applyWindowOptions } from './window'

export function registerOptionsIpc(s: PetState, stroll: Stroll, companion: Companion): void {
  ipcMain.on(IPC.petOptions, (e, raw: unknown) => {
    if (!s.fromHud(e)) return
    const before = s.options
    s.options = sanitizePetOptions(raw)
    const { options, win } = s
    if (options.locked || !options.stroll) stroll.stop()
    if (options.locked && s.drag) {
      s.drag = null
      companion.onDragCancel()
    }
    if (win && !win.isDestroyed()) {
      applyWindowOptions(s, win)
      const home = preferredArea(options.monitor)
      const [x, y] = win.getPosition()
      if (home && options.monitor !== before.monitor && !centreIn({ x, y }, s.size, home)) {
        stroll.stop()
        const to = defaultPetPosition(home, s.size)
        s.place(to)
        settings().set('petPosition', { ...to, size: s.size })
      } else if (options.locked && !before.locked) {
        settings().set('petPosition', { x, y, size: s.size })
      }
    }
    companion.refresh()
  })
  ipcMain.handle(IPC.petDisplays, (e): PetDisplay[] => {
    if (!s.fromHud(e)) return []
    const primary = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      label: `${i + 1}: ${d.size.width} x ${d.size.height} at ${Math.round(d.scaleFactor * 100)}%${d.id === primary ? ' (primary)' : ''}`
    }))
  })
}
