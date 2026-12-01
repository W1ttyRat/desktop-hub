import { join } from 'node:path'
import { BrowserWindow, screen, shell } from 'electron'
import { minWindowSize } from '@shared/ui/appearance'
import { readAppearance } from '../appearanceIpc'
import { settings } from '../store/settings'
import { HUD_DEFAULT_SIZE, restoreBounds, sanitizeHudState, settleBounds } from './hudState'
import type { Rect } from './petPosition'

let hudWindow: BrowserWindow | null = null
export const isHudWindow = (w: BrowserWindow): boolean => w === hudWindow

export function createHudWindow(icon: Electron.NativeImage, startup = false): BrowserWindow {
  const saved = sanitizeHudState(settings().get('hudWindow'))
  const primary = screen.getPrimaryDisplay().workArea
  const min = minWindowSize(readAppearance().uiScale, saved ? screen.getDisplayMatching(saved).workArea : primary)
  const bounds = saved && restoreBounds(saved, min, screen.getAllDisplays().map((d) => d.workArea), primary)

  const win = new BrowserWindow({
    ...HUD_DEFAULT_SIZE,
    ...bounds,
    minWidth: min.width,
    minHeight: min.height,
    show: false,
    frame: false,
    backgroundColor: '#07060d',
    icon,
    title: 'Desktop Hub',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      additionalArguments: startup ? ['--hub-startup'] : []
    }
  })

  hudWindow = win

  // Set again: at fractional display scaling the constructor comes out a few px larger, and that grew on every launch.
  if (bounds) win.setBounds(bounds)
  rememberBounds(win, bounds ?? win.getBounds(), saved?.maximized ?? false)
  win.once('ready-to-show', () => win.show())

  // No in-app navigation or popups. Plain http(s) links open in the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
  return win
}

/** Save size, position and maximized state; a window not yet shown (login start) keeps its saved maximized flag. */
function rememberBounds(win: BrowserWindow, initial: Rect, startMaximized: boolean): void {
  let pendingMaximize = startMaximized
  let timer: ReturnType<typeof setTimeout> | undefined
  // Tracked by hand: `getNormalBounds()` returns wrong coordinates on a second monitor with another scaling.
  let normal = initial
  const track = (): void => {
    if (!win.isMaximized() && !win.isMinimized() && !win.isFullScreen()) normal = settleBounds(win.getBounds(), normal)
  }
  const save = (): void => {
    clearTimeout(timer)
    if (win.isDestroyed()) return
    track()
    settings().set('hudWindow', { ...normal, maximized: pendingMaximize || win.isMaximized() })
  }
  // Debounced, so a maximize that is still animating is not read as the new normal size.
  const later = (): void => {
    clearTimeout(timer)
    timer = setTimeout(save, 400)
  }
  win.once('show', () => {
    if (pendingMaximize) win.maximize()
    pendingMaximize = false
  })
  win.on('resize', later)
  win.on('move', later)
  win.on('maximize', later)
  win.on('unmaximize', later)
  win.on('close', save)
}

export function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password
  } catch {
    return false
  }
}
