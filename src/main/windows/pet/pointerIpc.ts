// IPC for the pointer on the pet: click-through, drag and throw, pat and click.
import { ipcMain, screen } from 'electron'
import { IPC } from '@shared/ipc'
import type { Companion } from '../companion'
import type { PetState } from './state'
import type { Stroll } from './stroll'

export function registerPointerIpc(s: PetState, stroll: Stroll, companion: Companion, onRestore: () => void): void {
  ipcMain.on(IPC.petInteractive, (e, on: unknown) => {
    if (s.own(e)) s.win?.setIgnoreMouseEvents(on !== true, { forward: true })
  })
  ipcMain.on(IPC.petDragStart, (e) => {
    if (!s.own(e) || !s.win || s.options.locked || s.testing) return
    stroll.stop()
    companion.onDragStart()
    const [x, y] = s.win.getPosition()
    s.drag = { cursor: screen.getCursorScreenPoint(), origin: { x, y } }
  })
  ipcMain.on(IPC.petDragMove, (e) => {
    if (!s.own(e) || !s.drag) return
    const c = screen.getCursorScreenPoint()
    s.place({ x: s.drag.origin.x + c.x - s.drag.cursor.x, y: s.drag.origin.y + c.y - s.drag.cursor.y })
    companion.onDragMove()
  })
  ipcMain.on(IPC.petDragEnd, (e) => {
    if (!s.own(e) || !s.win || !s.drag) return
    s.drag = null
    companion.onDragEnd() // she flies on with the throw velocity and lands (position saved there)
  })
  ipcMain.on(IPC.petPat, (e) => {
    if (!s.own(e) || s.testing) return
    companion.wakeIfNapping()
    s.toHud(IPC.petPatted)
  })
  ipcMain.on(IPC.petClick, (e) => {
    if (!s.own(e) || s.testing) return
    companion.wakeIfNapping()
    s.toHud(IPC.petClicked)
    onRestore()
  })
}
