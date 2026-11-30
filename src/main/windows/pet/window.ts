// Creates the pet's BrowserWindow: transparent, click-through, never focused and locked to the pet page.
import { join } from 'node:path'
import { BrowserWindow } from 'electron'
import { currentPosition } from './screenSpot'
import type { PetState } from './state'

export function applyWindowOptions(s: PetState, w: BrowserWindow): void {
  w.setOpacity(s.options.opacity / 100)
  w.setAlwaysOnTop(s.options.onTop, 'floating')
}

/** `onLoad` runs after every load of the page, to resend what it needs. */
export function createPetWindow(s: PetState, onLoad: (w: BrowserWindow) => void): BrowserWindow {
  const w = new BrowserWindow({
    ...currentPosition(s.size, s.options.monitor),
    width: s.size,
    height: s.size,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    title: 'Desktop Hub pet',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  })
  applyWindowOptions(s, w)
  // Click-through until the pet renderer reports the pointer over the mascot.
  w.setIgnoreMouseEvents(true, { forward: true })
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  w.webContents.on('did-finish-load', () => onLoad(w))
  w.on('closed', () => {
    if (s.win === w) s.win = null
  })
  if (process.env.ELECTRON_RENDERER_URL) {
    void w.loadURL(`${process.env.ELECTRON_RENDERER_URL}/pet.html`)
  } else {
    void w.loadFile(join(import.meta.dirname, '../renderer/pet.html'))
  }
  return w
}
