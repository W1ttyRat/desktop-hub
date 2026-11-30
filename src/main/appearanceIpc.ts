/** Look settings in the main process (phase 55): store them, zoom the HUD window, handle the zoom shortcuts. */
import { BrowserWindow, ipcMain, screen } from 'electron'
import { IPC } from '@shared/ipc'
import { applyZoomAction, DEFAULT_APPEARANCE, minWindowSize, sanitizeAppearance, zoomShortcut, type Appearance } from '@shared/ui/appearance'
import { settings } from './store/settings'

export const readAppearance = (): Appearance => sanitizeAppearance(settings().get('appearance'))

function applyToWindow(win: BrowserWindow, a: Appearance): void {
  if (win.isDestroyed()) return
  win.webContents.setZoomFactor(a.uiScale / 100)
  const min = minWindowSize(a.uiScale, screen.getDisplayMatching(win.getBounds()).workArea)
  win.setMinimumSize(min.width, min.height)
  if (win.isMaximized() || win.isFullScreen()) return
  const b = win.getBounds()
  if (b.width < min.width || b.height < min.height)
    win.setBounds({ ...b, width: Math.max(b.width, min.width), height: Math.max(b.height, min.height) })
}

export function registerAppearanceIpc(hud: BrowserWindow): void {
  const save = (next: Appearance): Appearance => {
    settings().set('appearance', next)
    applyToWindow(hud, next)
    // Every window (HUD, quick prompt) restyles itself; only the HUD is zoomed.
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.appearanceChanged, next)
    return next
  }

  ipcMain.handle(IPC.appearanceGet, () => readAppearance())
  ipcMain.handle(IPC.appearanceSet, (_e, next: unknown) => save(sanitizeAppearance(next)))
  ipcMain.handle(IPC.appearanceReset, () => save({ ...DEFAULT_APPEARANCE }))

  hud.webContents.on('did-finish-load', () => applyToWindow(hud, readAppearance()))
  // Handled here so it also works with the terminal focused, and so the default menu's zoom never runs.
  hud.webContents.on('before-input-event', (e, input) => {
    const action = input.type === 'keyDown' ? zoomShortcut(input) : null
    if (!action) return
    e.preventDefault()
    save(applyZoomAction(readAppearance(), action))
  })
}
