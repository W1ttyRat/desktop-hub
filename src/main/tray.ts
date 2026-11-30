import { Menu, nativeImage, Tray, type BrowserWindow, type NativeImage } from 'electron'
import { summaryLine, type TaskSummary } from '@shared/notifications/tasks'
import { badgeColor, paintBadge } from './tasks/badge'

export interface TrayHandle {
  tray: Tray
  /** Phase 15: tooltip + menu line + badge dot follow the task summary. */
  setSummary(s: TaskSummary): void
}

/** Always-present tray icon so the app stays reachable when the HUD is hidden (and later, the pet). */
export function createTray(icon: NativeImage, getHud: () => BrowserWindow | null, quit: () => void): TrayHandle {
  const small = icon.resize({ width: 16, height: 16 })
  const tray = new Tray(small)
  const show = (): void => {
    const win = getHud()
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
  const menu = (line: string): Menu =>
    Menu.buildFromTemplate([
      { label: 'Show', click: show },
      ...(line ? [{ label: line, enabled: false }] : []),
      { type: 'separator' },
      { label: 'Quit', click: quit }
    ])
  tray.setToolTip('Desktop Hub')
  tray.setContextMenu(menu(''))
  tray.on('click', show)

  let lastKey = ''
  const setSummary = (s: TaskSummary): void => {
    const line = summaryLine(s)
    const color = badgeColor(s)
    const key = `${line}|${color?.join(',') ?? ''}`
    if (key === lastKey) return
    lastKey = key
    tray.setToolTip(line ? `Desktop Hub — ${line}` : 'Desktop Hub')
    tray.setContextMenu(menu(line))
    if (!color) {
      tray.setImage(small)
      return
    }
    const { width, height } = small.getSize()
    tray.setImage(nativeImage.createFromBitmap(paintBadge(small.toBitmap(), width, height, color), { width, height }))
  }
  return { tray, setSummary }
}
