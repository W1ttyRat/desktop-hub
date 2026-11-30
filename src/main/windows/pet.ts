import { join } from 'node:path'
import { BrowserWindow, ipcMain, screen } from 'electron'
import { IPC } from '@shared/ipc'
import { sanitizeSizes } from '@shared/rig'
import { DEFAULT_PET_OPTIONS, sanitizePetOptions, type PetDisplay, type PetOptions } from '@shared/petOptions'
import type { MascotInputs } from '@shared/mascot'
import { settings } from '../store/settings'
import { gazeFromCursor, quantizeGaze, sameGaze, type Gaze } from '@shared/gaze'
import { MOVE_STYLES, clampToArea, isMoveStyle, timingFor, type MoveStyle } from '@shared/zap'
import { clampPetPosition, defaultPetPosition, reanchorPet, strollTarget } from './petPosition'
import { Companion } from './companion'
import { createPetBreak } from './petBreak'
import { specOf } from '@shared/sprites'
import { isTestAnim, type TestAnim } from '@shared/testAnim'

/** Cursor poll period (ms): ~20 Hz, only while the pet is visible. */
const GAZE_POLL_MS = 50

/** How long the beam in / out clips play (the `arrive` / `leave` strips). */
const BEAM_MS = (specOf('arrive').frames / specOf('arrive').fps) * 1000 + 40

/** The pet height the stroll distances and speed were tuned for. */
const STRIDE_BASE = 280

export interface PetHandle {
  show(): void
  hide(): void
  destroy(): void
}

const primaryArea = (): Electron.Rectangle => screen.getPrimaryDisplay().workArea

/** The preferred monitor's work area, or null when none is set or it is unplugged. */
const preferredArea = (monitor: number | null): Electron.Rectangle | null =>
  screen.getAllDisplays().find((d) => d.id === monitor)?.workArea ?? null

const centreIn = (p: { x: number; y: number }, size: number, a: Electron.Rectangle): boolean => {
  const cx = p.x + size / 2
  const cy = p.y + size / 2
  return cx >= a.x && cx < a.x + a.width && cy >= a.y && cy < a.y + a.height
}

/** Where the pet should sit now: saved spot (kept on-screen and on the preferred monitor) or the default corner. */
function currentPosition(size: number, monitor: number | null): { x: number; y: number } {
  const areas = screen.getAllDisplays().map((d) => d.workArea)
  const saved = settings().get('petPosition')
  const pos = saved ? clampPetPosition(reanchorPet(saved, size), size, areas, primaryArea()) : null
  const home = preferredArea(monitor)
  if (home) return pos && centreIn(pos, size, home) ? pos : defaultPetPosition(home, size)
  return pos ?? defaultPetPosition(primaryArea(), size)
}

/**
 * The desktop pet: a transparent, always-on-top, click-through window that mirrors the HUD's mascot.
 * Created lazily and kept hidden until `show()`; `onRestore` is called when the pet is clicked.
 */
export function createPet(getHud: () => BrowserWindow | null, onRestore: () => void): PetHandle {
  let win: BrowserWindow | null = null
  let lastInputs: MascotInputs | null = null
  let drag: { cursor: Electron.Point; origin: { x: number; y: number } } | null = null

  // Phase 60: the animation the Mascot page is testing; while set, the pet holds still and its own behaviour is off.
  let testing: TestAnim | null = null
  let options: PetOptions = DEFAULT_PET_OPTIONS
  // Pet height in DIPs; the window is a square of the same edge.
  let size = sanitizeSizes(null).pet
  const homeAreas = (): Electron.Rectangle[] => {
    const home = preferredArea(options.monitor)
    return home ? [home] : screen.getAllDisplays().map((d) => d.workArea)
  }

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
  const petBreak = createPetBreak({
    fromHud: (e) => e.sender === getHud()?.webContents,
    fromPet: (e) => own(e),
    toHud: (ev) => {
      const hud = getHud()
      if (hud && !hud.isDestroyed()) hud.webContents.send(IPC.petBreakAction, ev)
    },
    toPet: (state) => toPet(IPC.petBreakState, state),
    showHud: () => onRestore()
  })
  // Phase 34: perch / toss / nap / dance. Created here so the zap helpers below can be handed to it.
  let fsHidden = false
  const companion: Companion = new Companion({
    win: () => win,
    size: () => size,
    homeAreas: () => homeAreas(),
    allowPerch: () => options.onTop && !options.locked,
    locked: () => options.locked,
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
    setHudMedia: (kind) => {
      const hud = getHud()
      if (hud && !hud.isDestroyed()) hud.webContents.send(IPC.petMedia, kind)
    },
    calm: () => move.calm,
    setOnTop: (on) => win?.setAlwaysOnTop(on && options.onTop, 'floating')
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
        place(target)
        toPet(IPC.petZap, { phase: 'in', ms: inMs, calm: move.calm })
      }, outMs + gapMs),
      setTimeout(() => {
        stopZap()
        done?.()
      }, outMs + gapMs + inMs)
    )
    return true
  }
  const nextStroll = (x: number, y: number): { x: number; y: number } =>
    strollTarget({ x, y }, size, homeAreas(), primaryArea(), Math.random(), Math.random(), size / STRIDE_BASE)
  const startZap = (): void => {
    if (!win || win.isDestroyed()) return
    const [x, y] = win.getPosition()
    // Fully inside the work area the window sits on (clampPetPosition only needs half of it visible, which cut her in half)
    const list = homeAreas()
    const ok = clampPetPosition(nextStroll(x, y), size, list, primaryArea())
    const area = list.find((a) => ok.x >= a.x && ok.x <= a.x + a.width && ok.y >= a.y && ok.y <= a.y + a.height) ?? list[0] ?? primaryArea()
    zapTo(clampToArea(ok, size, area))
  }
  const stopWalk = (): void => {
    stopZap()
    if (!walk) return
    clearInterval(walk)
    walk = null
    toPet(IPC.petWalking, { moving: false, dir: 1 })
  }
  const startWalk = (): void => {
    if (!win || win.isDestroyed() || !win.isVisible() || drag || walk || zapping || !roam || !options.stroll || options.locked || testing || companion.isBusy()) return
    if (move.style === 'zap') return startZap()
    const [x, y] = win.getPosition()
    const target = nextStroll(x, y)
    const dir: 1 | -1 = target.x >= x ? 1 : -1
    const STEP = Math.max(1, Math.round((2 * size) / STRIDE_BASE))
    toPet(IPC.petWalking, { moving: true, dir })
    walk = setInterval(() => {
      if (!win || win.isDestroyed() || !win.isVisible() || drag) return stopWalk()
      const [cx, cy] = win.getPosition()
      const left = target.x - cx
      if (Math.abs(left) <= STEP) {
        place({ x: target.x, y: cy })
        return stopWalk()
      }
      place({ x: cx + Math.sign(left) * STEP, y: cy })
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
    if (!own(e) || zapping || walk || !roam || options.locked || testing) return
    if (companion.onWalkRequest()) return
    startWalk()
  })
  ipcMain.on(IPC.petCompanion, (e, c: unknown) => {
    if (e.sender === getHud()?.webContents) companion.setSettings(c)
  })

  const own = (e: Electron.IpcMainEvent): boolean => win !== null && e.sender === win.webContents
  const place = (pos: { x: number; y: number }): void => {
    // setBounds with an explicit size: setPosition alone can resize the window when crossing DPI boundaries.
    win?.setBounds({ x: Math.round(pos.x), y: Math.round(pos.y), width: size, height: size })
  }
  const recheck = (): void => {
    if (win && win.isVisible() && !drag) place(currentPosition(size, options.monitor))
  }

  /** New pet height: the window follows it and the feet stay where they are. */
  const resize = (next: number): void => {
    if (next === size) return
    const old = size
    if (!win || win.isDestroyed()) {
      size = next
      return
    }
    stopWalk()
    const [x, y] = win.getPosition()
    size = next
    place(reanchorPet({ x, y, size: old }, size))
    companion.onResize()
  }

  const applyWindowOptions = (w: BrowserWindow): void => {
    w.setOpacity(options.opacity / 100)
    w.setAlwaysOnTop(options.onTop, 'floating')
  }
  ipcMain.on(IPC.petOptions, (e, raw: unknown) => {
    if (e.sender !== getHud()?.webContents) return
    const before = options
    options = sanitizePetOptions(raw)
    if (options.locked || !options.stroll) stopWalk()
    if (options.locked) drag = null
    if (win && !win.isDestroyed()) {
      applyWindowOptions(win)
      const home = preferredArea(options.monitor)
      const [x, y] = win.getPosition()
      if (home && options.monitor !== before.monitor && !centreIn({ x, y }, size, home)) {
        stopWalk()
        const to = defaultPetPosition(home, size)
        place(to)
        settings().set('petPosition', { ...to, size })
      } else if (options.locked && !before.locked) {
        settings().set('petPosition', { x, y, size })
      }
    }
    companion.refresh()
  })
  ipcMain.handle(IPC.petDisplays, (e): PetDisplay[] => {
    if (e.sender !== getHud()?.webContents) return []
    const primary = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      label: `${i + 1}: ${d.size.width} x ${d.size.height} at ${Math.round(d.scaleFactor * 100)}%${d.id === primary ? ' (primary)' : ''}`
    }))
  })

  ipcMain.on(IPC.petPushInputs, (e, inputs: MascotInputs) => {
    if (e.sender !== getHud()?.webContents) return
    lastInputs = inputs
    resize(sanitizeSizes(inputs?.sizes).pet)
    if (win && !win.isDestroyed()) win.webContents.send(IPC.petInputs, inputs)
  })
  ipcMain.on(IPC.petInteractive, (e, on: unknown) => {
    if (own(e)) win?.setIgnoreMouseEvents(on !== true, { forward: true })
  })
  ipcMain.on(IPC.petDragStart, (e) => {
    if (!own(e) || !win || options.locked || testing) return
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
  ipcMain.on(IPC.petPat, (e) => {
    if (!own(e) || testing) return
    companion.wakeIfNapping()
    const hud = getHud()
    if (hud && !hud.isDestroyed()) hud.webContents.send(IPC.petPatted)
  })
  ipcMain.on(IPC.petClick, (e) => {
    if (!own(e) || testing) return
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
      ...currentPosition(size, options.monitor),
      width: size,
      height: size,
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
    applyWindowOptions(w)
    // Click-through until the pet renderer reports the pointer over the mascot.
    w.setIgnoreMouseEvents(true, { forward: true })
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
    w.webContents.on('did-finish-load', () => {
      if (lastInputs) w.webContents.send(IPC.petInputs, lastInputs)
      w.webContents.send(IPC.petRoam, roam)
      if (testing) w.webContents.send(IPC.petTest, testing)
      w.webContents.send(IPC.petBreakState, petBreak.state())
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

  /** Stop everything the pet does on its own. */
  const quiet = (): void => {
    drag = null
    stopWalk()
    stopPolling()
    companion.onHide()
    if (beamTimer) clearTimeout(beamTimer)
    fsHidden = false
  }
  /** Drop the test pose without deciding whether the pet window stays. */
  const clearTest = (): boolean => {
    if (!testing) return false
    testing = null
    const hud = getHud()
    if (hud && !hud.isDestroyed()) hud.webContents.removeListener('did-start-loading', endTest)
    toPet(IPC.petTest, null)
    return true
  }
  /** Back to normal: the pet goes away again if the HUD is on screen, otherwise it carries on as the desktop pet. */
  function endTest(): void {
    if (!clearTest()) return
    const hud = getHud()
    if (hud && !hud.isDestroyed() && hud.isVisible() && !hud.isMinimized()) win?.hide()
    else handle.show()
  }
  ipcMain.on(IPC.petTest, (e, anim: unknown) => {
    if (e.sender !== getHud()?.webContents) return
    if (!isTestAnim(anim)) return endTest()
    const w = ensure()
    if (!testing) {
      quiet()
      toPet(IPC.petPose, { pose: null, facing: null })
      place(currentPosition(size, options.monitor))
      w.setIgnoreMouseEvents(true, { forward: true })
      e.sender.once('did-start-loading', endTest) // a reload loses the page that would end the test
    }
    testing = anim
    toPet(IPC.petTest, anim)
    if (w.isVisible()) return
    const reveal = (): void => {
      if (!testing || w.isDestroyed() || w.isVisible()) return
      w.showInactive()
      toPet(IPC.petShown, undefined)
    }
    // A new window is not loaded yet.
    if (w.webContents.isLoading()) w.webContents.once('did-finish-load', reveal)
    else reveal()
  })

  const handle: PetHandle = {
    show() {
      clearTest()
      const w = ensure()
      stopWalk()
      place(currentPosition(size, options.monitor))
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
      clearTest()
      quiet()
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
      petBreak.destroy()
      if (beamTimer) clearTimeout(beamTimer)
      stopPolling()
      stopWalk()
      if (win && !win.isDestroyed()) win.destroy()
      win = null
    }
  }
  return handle
}
