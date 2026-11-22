import { Menu, Tray, type BrowserWindow, type NativeImage } from 'electron'

/** Always-present tray icon so the app stays reachable when the HUD is hidden (and later, the pet). */
export function createTray(icon: NativeImage, getHud: () => BrowserWindow | null, quit: () => void): Tray {
  const tray = new Tray(icon.resize({ width: 16, height: 16 }))
  const show = (): void => {
    const win = getHud()
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    // The HUD's show/restore events hide the pet.
  }
  tray.setToolTip('Desktop Hub')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show', click: show },
      { type: 'separator' },
      { label: 'Quit', click: quit }
    ])
  )
  tray.on('click', show)
  return tray
}
