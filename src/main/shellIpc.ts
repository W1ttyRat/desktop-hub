/** Shell layout in the main process (phase 56): store the preferences and handle "reset layout" (button or Ctrl+Shift+9). */
import { ipcMain, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc'
import { isLayoutResetShortcut } from '@shared/ui/shell'
import { createLayoutStore } from './store/layouts'

export function registerShellIpc(hud: BrowserWindow): void {
  const store = createLayoutStore()
  const reset = (): void => {
    const next = store.resetAll()
    if (!hud.isDestroyed()) hud.webContents.send(IPC.shellWasReset, next)
  }

  ipcMain.handle(IPC.shellGet, () => store.getShell())
  ipcMain.handle(IPC.shellSet, (_e, next: unknown) => store.setShell(next))
  ipcMain.handle(IPC.shellReset, reset)

  hud.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || !isLayoutResetShortcut(input)) return
    e.preventDefault()
    reset()
  })
}
