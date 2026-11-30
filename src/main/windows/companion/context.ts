// The state and actions the companion's parts (perching, flight, nap, prank) share; `Companion` implements it.
import type { BrowserWindow } from 'electron'
import type { CompanionSettings } from '@shared/pet/desktop'
import type { Area, PerchRider, WinRect } from '@shared/pet/perch'
import type { MediaKind } from '@shared/pet/media'
import type { Pose } from '@shared/mascot/pose'
import type { DesktopHost } from '../../desktop/host'
import type { Placement, Pt } from './placement'

export type Mode = 'free' | 'perched' | 'dragging' | 'flying' | 'landing' | 'napping' | 'mischief'

export interface CompanionDeps {
  win(): BrowserWindow | null
  /** Pet height in px; the window is a square of the same edge. */
  size(): number
  /** Work areas the pet may hop to on its own (the preferred monitor, or all). */
  homeAreas(): Area[]
  /** False while the pet options rule perching out (locked, or not always on top). */
  allowPerch(): boolean
  /** Is the pet locked in place? */
  locked(): boolean
  /** Tell the pet renderer which pose to force (null = its normal pose) and optionally a facing. */
  setPose(pose: Pose | null, facing?: 1 | -1 | null): void
  /** Glitch-jump the window to `pos` (top-left); calls `done` when the pet is visible again. Returns false when it cannot. */
  zapTo(pos: Pt, done: () => void): boolean
  /** Is the pet window shown (not hidden by a full-screen app)? */
  visible(): boolean
  hideForFullscreen(hide: boolean): void
  /** Tell the HUD what its mascot should react to. */
  setHudMedia(kind: MediaKind): void
  calm(): boolean
  /** Phase 72: false drops the pet out of always-on-top (to hide behind a window), true restores the option. */
  setOnTop(on: boolean): void
}

export interface CompanionContext {
  readonly d: CompanionDeps
  readonly host: DesktopHost
  readonly pos: Placement
  /** Timeouts that a drag, a flight or the end of a prank cancels. */
  timers: ReturnType<typeof setTimeout>[]
  cfg: CompanionSettings
  mode: Mode
  wins: WinRect[]
  rider: PerchRider | null
  fullscreen: boolean
  shown: boolean
  moving: boolean
  lastMoveAt: number
  canPerch(): boolean
  playing(): MediaKind
  applyRates(): void
  applyPose(): void
  clearTimers(): void
  stopAll(): void
}
