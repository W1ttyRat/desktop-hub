// The desktop pet window: wires its parts together and exposes show / hide / destroy.
import { ipcMain, screen, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc'
import type { MascotInputs } from '@shared/mascot/mascot'
import { sanitizeSizes } from '@shared/mascot/rig'
import { specOf } from '@shared/mascot/sprites'
import { createPetBreak } from '../petBreak'
import { reanchorPet } from '../petPosition'
import { createPetCompanion } from './companionLink'
import { createGazeTracker } from './gazeTracker'
import { registerMovementIpc } from './movementIpc'
import { registerOptionsIpc } from './optionsIpc'
import { registerPointerIpc } from './pointerIpc'
import { currentPosition } from './screenSpot'
import { createPetState } from './state'
import { createStroll } from './stroll'
import { registerTestMode } from './testMode'
import { createPetWindow } from './window'
import { createZapJump } from './zapJump'

/** How long the beam in / out clips play (the `arrive` / `leave` strips). */
const BEAM_MS = (specOf('arrive').frames / specOf('arrive').fps) * 1000 + 40

export interface PetHandle {
  show(): void
  hide(): void
  destroy(): void
}

/**
 * The desktop pet: a transparent, always-on-top, click-through window that mirrors the HUD's mascot.
 * Created lazily and kept hidden until `show()`; `onRestore` is called when the pet is clicked.
 */
export function createPet(getHud: () => BrowserWindow | null, onRestore: () => void): PetHandle {
  const s = createPetState(getHud)
  let lastInputs: MascotInputs | null = null
  let beamTimer: ReturnType<typeof setTimeout> | null = null

  const petBreak = createPetBreak({
    fromHud: (e) => s.fromHud(e),
    fromPet: (e) => s.own(e),
    toHud: (ev) => s.toHud(IPC.petBreakAction, ev),
    toPet: (state) => s.toPet(IPC.petBreakState, state),
    showHud: () => onRestore()
  })
  const gaze = createGazeTracker(s)
  const zap = createZapJump(s)
  const stroll = createStroll(s, zap)
  const companion = createPetCompanion(s, zap)
  registerMovementIpc(s, zap, stroll, companion)
  registerOptionsIpc(s, stroll, companion)
  registerPointerIpc(s, stroll, companion, onRestore)

  const recheck = (): void => {
    if (s.win && s.win.isVisible() && !s.drag) s.place(currentPosition(s.size, s.options.monitor))
  }

  /** New pet height: the window follows it and the feet stay where they are. */
  const resize = (next: number): void => {
    if (next === s.size) return
    const old = s.size
    if (!s.win || s.win.isDestroyed()) {
      s.size = next
      return
    }
    stroll.stop()
    const [x, y] = s.win.getPosition()
    s.size = next
    s.place(reanchorPet({ x, y, size: old }, s.size))
    companion.onResize()
  }

  ipcMain.on(IPC.petPushInputs, (e, inputs: MascotInputs) => {
    if (!s.fromHud(e)) return
    lastInputs = inputs
    resize(sanitizeSizes(inputs?.sizes).pet)
    s.toPet(IPC.petInputs, inputs)
  })

  screen.on('display-removed', recheck)
  screen.on('display-metrics-changed', recheck)

  function ensure(): BrowserWindow {
    if (s.win && !s.win.isDestroyed()) return s.win
    s.win = createPetWindow(s, (w) => {
      if (lastInputs) w.webContents.send(IPC.petInputs, lastInputs)
      w.webContents.send(IPC.petRoam, s.roam)
      if (s.testing) w.webContents.send(IPC.petTest, s.testing)
      w.webContents.send(IPC.petBreakState, petBreak.state())
    })
    return s.win
  }

  /** Stop everything the pet does on its own. */
  const quiet = (): void => {
    s.drag = null
    stroll.stop()
    gaze.stop()
    companion.onHide()
    if (beamTimer) clearTimeout(beamTimer)
    s.fsHidden = false
  }

  const testMode = registerTestMode(s, { ensure, quiet, show: () => handle.show() })

  const handle: PetHandle = {
    show() {
      testMode.clear()
      const w = ensure()
      stroll.stop()
      s.place(currentPosition(s.size, s.options.monitor))
      w.setIgnoreMouseEvents(true, { forward: true })
      w.showInactive()
      w.webContents.send(IPC.petShown)
      // Phase 34: she beams in (the baked `arrive` clip: scanline reveal + light column).
      s.fsHidden = false
      if (beamTimer) clearTimeout(beamTimer)
      s.toPet(IPC.petPose, { pose: 'arrive', facing: null })
      beamTimer = setTimeout(() => companion.onShow(), BEAM_MS)
      gaze.start()
    },
    hide() {
      testMode.clear()
      quiet()
      const w = s.win
      if (!w || w.isDestroyed() || !w.isVisible()) return
      // Phase 34: she beams out first (the `leave` clip), then the window goes.
      s.toPet(IPC.petPose, { pose: 'leave', facing: null })
      beamTimer = setTimeout(() => {
        if (!w.isDestroyed()) w.hide()
      }, BEAM_MS)
    },
    destroy() {
      companion.destroy()
      petBreak.destroy()
      if (beamTimer) clearTimeout(beamTimer)
      gaze.stop()
      stroll.stop()
      if (s.win && !s.win.isDestroyed()) s.win.destroy()
      s.win = null
    }
  }
  return handle
}
