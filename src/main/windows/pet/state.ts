// The pet window's shared state and the few helpers every part of it needs.
import type { BrowserWindow } from 'electron'
import { DEFAULT_PET_OPTIONS, type PetOptions } from '@shared/mascot/petOptions'
import { sanitizeSizes } from '@shared/mascot/rig'
import type { TestAnim } from '@shared/mascot/testAnim'
import { MOVE_STYLES, type MoveStyle } from '@shared/mascot/zap'

export type Pt = { x: number; y: number }

export interface PetState {
  win: BrowserWindow | null
  /** Pet height in DIPs; the window is a square of the same edge. */
  size: number
  options: PetOptions
  drag: { cursor: Pt; origin: Pt } | null
  /** Phase 60: the animation the Mascot page is testing; while set, the pet holds still and its own behaviour is off. */
  testing: TestAnim | null
  /** Phase 30: movement style. `zap` (default) glitches out, jumps the window while it is invisible, then reveals it. */
  move: { style: MoveStyle; calm: boolean }
  /** Phase 27: the roam toggle sent by the HUD. */
  roam: boolean
  /** Hidden because a full-screen app is on top. */
  fsHidden: boolean
  getHud(): BrowserWindow | null
  toPet(channel: string, payload: unknown): void
  toHud(channel: string, ...args: unknown[]): void
  fromHud(e: { sender: Electron.WebContents }): boolean
  own(e: { sender: Electron.WebContents }): boolean
  place(pos: Pt): void
}

export function createPetState(getHud: () => BrowserWindow | null): PetState {
  const s: PetState = {
    win: null,
    size: sanitizeSizes(null).pet,
    options: DEFAULT_PET_OPTIONS,
    drag: null,
    testing: null,
    move: { style: MOVE_STYLES[0], calm: false },
    roam: true,
    fsHidden: false,
    getHud,
    toPet(channel, payload) {
      if (s.win && !s.win.isDestroyed()) s.win.webContents.send(channel, payload)
    },
    toHud(channel, ...args) {
      const hud = getHud()
      if (hud && !hud.isDestroyed()) hud.webContents.send(channel, ...args)
    },
    fromHud: (e) => e.sender === getHud()?.webContents,
    own: (e) => s.win !== null && e.sender === s.win.webContents,
    place(pos) {
      // setBounds with an explicit size: setPosition alone can resize the window when crossing DPI boundaries.
      s.win?.setBounds({ x: Math.round(pos.x), y: Math.round(pos.y), width: s.size, height: s.size })
    }
  }
  return s
}
