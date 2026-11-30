// Phase 60: shows the pet holding the animation the Mascot page is testing.
import { ipcMain, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc'
import { isTestAnim } from '@shared/mascot/testAnim'
import { currentPosition } from './screenSpot'
import type { PetState } from './state'

export interface TestModeDeps {
  ensure(): BrowserWindow
  /** Stop everything the pet does on its own. */
  quiet(): void
  /** Carry on as the desktop pet. */
  show(): void
}

/** `clear` drops the test pose without deciding whether the pet window stays. */
export function registerTestMode(s: PetState, deps: TestModeDeps): { clear(): boolean } {
  const clear = (): boolean => {
    if (!s.testing) return false
    s.testing = null
    const hud = s.getHud()
    if (hud && !hud.isDestroyed()) hud.webContents.removeListener('did-start-loading', end)
    s.toPet(IPC.petTest, null)
    return true
  }
  /** Back to normal: the pet goes away again if the HUD is on screen, otherwise it carries on as the desktop pet. */
  function end(): void {
    if (!clear()) return
    const hud = s.getHud()
    if (hud && !hud.isDestroyed() && hud.isVisible() && !hud.isMinimized()) s.win?.hide()
    else deps.show()
  }
  ipcMain.on(IPC.petTest, (e, anim: unknown) => {
    if (!s.fromHud(e)) return
    if (!isTestAnim(anim)) return end()
    const w = deps.ensure()
    if (!s.testing) {
      deps.quiet()
      s.toPet(IPC.petPose, { pose: null, facing: null })
      s.place(currentPosition(s.size, s.options.monitor))
      w.setIgnoreMouseEvents(true, { forward: true })
      e.sender.once('did-start-loading', end) // a reload loses the page that would end the test
    }
    s.testing = anim
    s.toPet(IPC.petTest, anim)
    if (w.isVisible()) return
    const reveal = (): void => {
      if (!s.testing || w.isDestroyed() || w.isVisible()) return
      w.showInactive()
      s.toPet(IPC.petShown, undefined)
    }
    // A new window is not loaded yet.
    if (w.webContents.isLoading()) w.webContents.once('did-finish-load', reveal)
    else reveal()
  })
  return { clear }
}
