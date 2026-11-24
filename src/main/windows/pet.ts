import { join } from 'node:path'
import { BrowserWindow, ipcMain, screen } from 'electron'
import { IPC } from '@shared/ipc'
import { PET_WINDOW } from '@shared/rig'
import type { MascotInputs } from '@shared/mascot'
import { settings } from '../store/settings'
import { gazeFromCursor, quantizeGaze, sameGaze, type Gaze } from '@shared/gaze'
import { MOVE_STYLES, clampToArea, isMoveStyle, timingFor, type MoveStyle } from '@shared/zap'
import { clampPetPosition, defaultPetPosition, strollTarget } from './petPosition'
import { Companion } from './companion'
import { specOf } from '@shared/sprites'

/** Cursor poll period (ms): ~20 Hz, only while the pet is visible. */
const GAZE_POLL_MS = 50

/** How long the beam in / out clips play (the `arrive` / `leave` strips). */
const BEAM_MS = (specOf('arrive').frames / specOf('arrive').fps) * 1000 + 40

/** Pet window edge in DIPs (square, transparent). Fits the large character; smaller ones stand at its bottom centre. */
export const PET_SIZE = PET_WINDOW

export interface PetHandle {
  show(): void
  hide(): void
  destroy(): void
}

const primaryArea = (): Electron.Rectangle => screen.getPrimaryDisplay().workArea

/** Where the pet should sit now: saved spot (kept on-screen) or the default corner. */
function currentPosition(): { x: number; y: number } {
  const areas = screen.getAllDisplays().map((d) => d.workArea)
  const saved = settings().get('petPosition')
  return saved
    ? clampPetPosition(saved, PET_SIZE, areas, primaryArea())
    : defaultPetPosition(primaryArea(), PET_SIZE)
}

/**
 * The desktop pet: a transparent, always-on-top, click-through window that mirrors the HUD's mascot.
 * Created lazily and kept hidden until `show()`; `onRestore` is called when the pet is clicked.
 */
export function createPet(getHud: () => BrowserWindow | null, onRestore: () => void): PetHandle {
  let win: BrowserWindow | null = null
  let lastInputs: MascotInputs | null = null
  let drag: { cursor: Electron.Point; origin: { x: number; y: number } } | null = null

  let beamTimer: ReturnType<typeof setTimeout> | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let lastGaze: Gaze | null = null
  const toHud = (g: Gaze | null): void => {
    const hud = getHud()
    if (hud && !hud.isDestroyed()) hud.webContents.send(IPC.petCursor, g)
  }
  const poll = (): void => {
    if (!win || win.isDestroyed() || !win.isVisible()) return
    const g = quantizeGaze(gazeFromCursor(screen.getCursorScreenPoint(), win.getBounds()))
    if (sameGaze(lastGaze, g)) return // idle cursor: no IPC at all
    lastGaze = g
    toHud(g)
  }
  const startPolling = (): void => {
    if (pollTimer) return
    lastGaze = null
    pollTimer = setInterval(poll, GAZE_POLL_MS)
  }
  const stopPolling = (): void => {
    if (!pollTimer) return
    clearInterval(pollTimer)
    pollTimer = null
    lastGaze = null
    toHud(null)
  }

  // Phase 27: a short stroll along the desktop edge, only while the roam toggle (sent by the HUD) is on.
  let roam = true
  let walk: ReturnType<typeof setInterval> | null = null
  const toPet = (ch: string, payload: unknown): void => {
    if (win && !win.isDestroyed()) win.webContents.send(ch, payload)
  }
  // Phase 34: perch / toss / nap / dance. Created here so the zap helpers below can be handed to it.
  let fsHidden = false
  const companion: Companion = new Companion({
    win: () => win,
    scale: () => lastInputs?.scale ?? 'medium',
    setPose: (pose, facing) => toPet(IPC.petPose, { pose, facing: facing ?? null }),
    zapTo: (pos, done) => zapTo(pos, done),
    visible: () => !!win && !win.isDestroyed() && (win.isVisible() || fsHidden),
    hideForFullscreen: (hide) => {
      if (!win || win.isDestroyed()) return
      if (hide && win.isVisible() && !fsHidden) {
        fsHidden = true
        win.hide()
      } else if (!hide && fsHidden) {
        fsHidden = false
        win.showInactive()
      }
    },
    calm: () => move.calm
  })
  // Phase 30: movement style. `zap` (default) glitches out, jumps the window while it is invisible, then reveals it.
  let move: { style: MoveStyle; calm: boolean } = { style: MOVE_STYLES[0], calm: false }
  let zapTimers: ReturnType<typeof setTimeout>[] = []
  let zapping = false
  const stopZap = (): void => {
    if (!zapping) return
    zapTimers.forEach(clearTimeout)
    zapTimers = []
    zapping = false
    toPet(IPC.petZap, { phase: 'end', ms: 0, calm: move.calm })
  }
  const areas = (): Electron.Rectangle[] => screen.getAllDisplays().map((d) => d.workArea)
  /** Glitch-jump the window to `target` (top-left) while it is invisible; `done` runs once it is visible again. */
  const zapTo = (target: { x: number; y: number }, done?: () => void): boolean => {
    if (!win || win.isDestroyed() || zapping || drag) return false
    const t = timingFor(move.calm)
    const outMs = t.out * 1000
    const inMs = t.in * 1000
    const gapMs = (t.gapMin + Math.random() * (t.gapMax - t.gapMin)) * 1000
    zapping = true
    win.setIgnoreMouseEvents(true, { forward: true }) // nothing clickable while it flickers
    toPet(IPC.petZap, { phase: 'out', ms: outMs, calm: move.calm })
    zapTimers.push(
      setTimeout(() => {
        if (!win || win.isDestroyed() || drag) return stopZap()
        win.setBounds({ x: Math.round(target.x), y: Math.round(target.y), width: PET_SIZE, height: PET_SIZE })
        toPet(IPC.petZap, { phase: 'in', ms: inMs, calm: move.calm })
      }, outMs + gapMs),
      setTimeout(() => {
        stopZap()
        done?.()
      }, outMs + gapMs + inMs)
    )
    return true
  }
  const startZap = (): void => {
    if (!win || win.isDestroyed()) return
    const [x, y] = win.getPosition()
    const raw = strollTarget({ x, y }, PET_SIZE, areas(), primaryArea(), Math.random(), Math.random())
    // Fully inside the work area the window sits on (clampPetPosition only needs half of it visible, which cut her in half)
    const ok = clampPetPosition(raw, PET_SIZE, areas(), primaryArea())
    const list = areas()
    const area = list.find((a) => ok.x >= a.x && ok.x <= a.x + a.width && ok.y >= a.y && ok.y <= a.y + a.height) ?? list[0] ?? primaryArea()
    zapTo(clampToArea(ok, PET_SIZE, area))
  }
  const stopWalk = (): void => {
    stopZap()
    if (!walk) return
    clearInterval(walk)
    walk = null
    toPet(IPC.petWalking, { moving: false, dir: 1 })
  }
  const startWalk = (): void => {
    if (!win || win.isDestroyed() || !win.isVisible() || drag || walk || zapping || !roam || companion.isBusy()) return
    if (move.style === 'zap') return startZap()
    const [x, y] = win.getPosition()
    const target = strollTarget({ x, y }, PET_SIZE, screen.getAllDisplays().map((d) => d.workArea), primaryArea(), Math.random(), Math.random())
    const dir: 1 | -1 = target.x >= x ? 1 : -1
    const STEP = 2
    toPet(IPC.petWalking, { moving: true, dir })
    walk = setInterval(() => {
      if (!win || win.isDestroyed() || !win.isVisible() || drag) return stopWalk()
      const [cx, cy] = win.getPosition()
      const left = target.x - cx
      if (Math.abs(left) <= STEP) {
        win.setBounds({ x: target.x, y: cy, width: PET_SIZE, height: PET_SIZE })
        return stopWalk()
      }
      win.setBounds({ x: cx + Math.sign(left) * STEP, y: cy, width: PET_SIZE, height: PET_SIZE })
    }, 33)
  }
  ipcMain.on(IPC.petRoamFlag, (e, on: unknown) => {
    if (e.sender !== getHud()?.webContents) return
    roam = on === true
    if (!roam) stopWalk()
    toPet(IPC.petRoam, roam)
  })
  ipcMain.on(IPC.petMove, (e, m: unknown) => {
    if (e.sender !== getHud()?.webContents) return
    const o = m as { style?: unknown; calm?: unknown } | null
    if (!o || !isMoveStyle(o.style)) return
    move = { style: o.style, calm: o.calm === true }
    if (move.style !== 'zap') stopZap()
    companion.refresh()
  })
  ipcMain.on(IPC.petWalk, (e) => {
    if (!own(e) || zapping || walk || !roam) return
    if (companion.onWalkRequest()) return
    startWalk()
  })
  ipcMain.on(IPC.petCompanion, (e, c: unknown) => {
    if (e.sender === getHud()?.webContents) companion.setSettings(c)
  })

  const own = (e: Electron.IpcMainEvent): boolean => win !== null && e.sender === win.webContents
  const place = (pos: { x: number; y: number }): void => {
    // setBounds with an explicit size: setPosition alone can resize the window when crossing DPI boundaries.
    win?.setBounds({ x: Math.round(pos.x), y: Math.round(pos.y), width: PET_SIZE, height: PET_SIZE })
  }
  const recheck = (): void => {
    if (win && win.isVisible() && !drag) place(currentPosition())
  }

  ipcMain.on(IPC.petPushInputs, (e, inputs: MascotInputs) => {
    if (e.sender !== getHud()?.webContents) return
    lastInputs = inputs
    if (win && !win.isDestroyed()) win.webContents.send(IPC.petInputs, inputs)
  })
  ipcMain.on(IPC.petInteractive, (e, on: unknown) => {
    if (own(e)) win?.setIgnoreMouseEvents(on !== true, { forward: true })
  })
  ipcMain.on(IPC.petDragStart, (e) => {
    if (!own(e) || !win) return
    stopWalk()
    companion.onDragStart()
    const [x, y] = win.getPosition()
    drag = { cursor: screen.getCursorScreenPoint(), origin: { x, y } }
  })
  ipcMain.on(IPC.petDragMove, (e) => {
    if (!own(e) || !drag) return
    const c = screen.getCursorScreenPoint()
    place({ x: drag.origin.x + c.x - drag.cursor.x, y: drag.origin.y + c.y - drag.cursor.y })
    companion.onDragMove()
  })
  ipcMain.on(IPC.petDragEnd, (e) => {
    if (!own(e) || !win || !drag) return
    drag = null
    companion.onDragEnd() // she flies on with the throw velocity and lands (position saved there)
  })
  ipcMain.on(IPC.petClick, (e) => {
    if (!own(e)) return
    companion.wakeIfNapping()
    const hud = getHud()
    if (hud && !hud.isDestroyed()) hud.webContents.send(IPC.petClicked)
    onRestore()
  })

  screen.on('display-removed', recheck)
  screen.on('display-metrics-changed', recheck)

  function ensure(): BrowserWindow {
    if (win && !win.isDestroyed()) return win
    const w = new BrowserWindow({
      ...currentPosition(),
      width: PET_SIZE,
      height: PET_SIZE,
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
    w.setAlwaysOnTop(true, 'floating')
    // Click-through until the pet renderer reports the pointer over the mascot.
    w.setIgnoreMouseEvents(true, { forward: true })
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
    w.webContents.on('did-finish-load', () => {
      if (lastInputs) w.webContents.send(IPC.petInputs, lastInputs)
      w.webContents.send(IPC.petRoam, roam)
    })
    w.on('closed', () => {
      if (win === w) win = null
    })
    if (process.env.ELECTRON_RENDERER_URL) {
      void w.loadURL(`${process.env.ELECTRON_RENDERER_URL}/pet.html`)
    } else {
      void w.loadFile(join(import.meta.dirname, '../renderer/pet.html'))
    }
    win = w
    return w
  }

  return {
    show() {
      const w = ensure()
      stopWalk()
      place(currentPosition())
      w.setIgnoreMouseEvents(true, { forward: true })
      w.showInactive()
      w.webContents.send(IPC.petShown)
      // Phase 34: she beams in (the baked `arrive` clip: scanline reveal + light column).
      fsHidden = false
      if (beamTimer) clearTimeout(beamTimer)
      toPet(IPC.petPose, { pose: 'arrive', facing: null })
      beamTimer = setTimeout(() => companion.onShow(), BEAM_MS)
      startPolling()
    },
    hide() {
      drag = null
      stopWalk()
      stopPolling()
      companion.onHide()
      if (beamTimer) clearTimeout(beamTimer)
      fsHidden = false
      if (!win || win.isDestroyed() || !win.isVisible()) return
      // Phase 34: she beams out first (the `leave` clip), then the window goes.
      toPet(IPC.petPose, { pose: 'leave', facing: null })
      const w = win
      beamTimer = setTimeout(() => {
        if (!w.isDestroyed()) w.hide()
      }, BEAM_MS)
    },
    destroy() {
      companion.destroy()
      if (beamTimer) clearTimeout(beamTimer)
      stopPolling()
      stopWalk()
      if (win && !win.isDestroyed()) win.destroy()
      win = null
    }
  }
}
