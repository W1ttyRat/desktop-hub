import { join } from 'node:path'
import { BrowserWindow, ipcMain, screen } from 'electron'
import { IPC } from '@shared/ipc'
import type { QuickPromptRequest } from '@shared/ui/hotkey'
import { listKnownProjectPaths } from '../projects/service'
import { pathKey } from '../projects/scanner'

const WIDTH = 620
const HEIGHT = 380

export interface QuickHandle {
  open(): void
  toggle(): void
  destroy(): void
}

/**
 * The small always-on-top quick-prompt window (global hotkey). It only collects {project, text}; main validates
 * the project and hands the prompt to the HUD, which owns every session tab.
 */
export function createQuick(getHud: () => BrowserWindow | null, showHud: () => void): QuickHandle {
  let win: BrowserWindow | null = null
  const fromHud = (e: Electron.IpcMainEvent): boolean => e.sender === getHud()?.webContents
  const own = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    win !== null && !win.isDestroyed() && e.sender === win.webContents

  ipcMain.on(IPC.quickOpen, (e) => {
    if (fromHud(e)) handle.open()
  })
  ipcMain.on(IPC.quickHide, (e) => {
    if (own(e)) win?.hide()
  })
  ipcMain.handle(IPC.quickSubmit, async (e, req: unknown) => {
    if (!own(e)) throw new Error('Not allowed')
    const r = (req ?? {}) as Partial<QuickPromptRequest>
    if (typeof r.path !== 'string' || typeof r.text !== 'string' || !r.text.trim()) throw new Error('Invalid prompt')
    const wanted = r.path
    const known = (await listKnownProjectPaths()).find((p) => pathKey(p) === pathKey(wanted))
    if (!known) throw new Error('Unknown project')
    const hud = getHud()
    if (!hud || hud.isDestroyed()) throw new Error('The hub window is gone')
    win?.hide()
    showHud()
    hud.webContents.send(IPC.quickPrompt, { path: known, text: r.text.slice(0, 20_000) } satisfies QuickPromptRequest)
  })

  function ensure(): BrowserWindow {
    if (win && !win.isDestroyed()) return win
    const w = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      show: false,
      frame: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      backgroundColor: '#07060d',
      title: 'Desktop Hub quick prompt',
      webPreferences: {
        preload: join(import.meta.dirname, '../preload/index.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        spellcheck: false
      }
    })
    w.setAlwaysOnTop(true, 'floating')
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
    // Click away = dismiss (like a launcher).
    w.on('blur', () => {
      if (!w.isDestroyed() && w.isVisible()) w.hide()
    })
    w.on('closed', () => {
      if (win === w) win = null
    })
    if (process.env.ELECTRON_RENDERER_URL) {
      void w.loadURL(`${process.env.ELECTRON_RENDERER_URL}/quick.html`)
    } else {
      void w.loadFile(join(import.meta.dirname, '../renderer/quick.html'))
    }
    win = w
    return w
  }

  const present = (w: BrowserWindow): void => {
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    w.setBounds({
      x: Math.round(area.x + (area.width - WIDTH) / 2),
      y: Math.round(area.y + area.height * 0.18),
      width: WIDTH,
      height: HEIGHT
    })
    w.show()
    w.focus()
    w.webContents.send(IPC.quickShown)
  }

  const handle: QuickHandle = {
    open() {
      const w = ensure()
      if (w.isVisible()) w.focus()
      else if (w.webContents.isLoading()) w.webContents.once('did-finish-load', () => present(w))
      else present(w)
    },
    toggle() {
      const w = ensure()
      if (w.isVisible()) {
        w.hide()
        return
      }
      if (w.webContents.isLoading()) w.webContents.once('did-finish-load', () => present(w))
      else present(w)
    },
    destroy() {
      if (win && !win.isDestroyed()) win.destroy()
      win = null
    }
  }
  return handle
}
