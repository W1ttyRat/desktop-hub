// The pet's desktop companion: owns the shared state and reacts to settings, visibility, windows and media.
import { screen } from 'electron'
import { DEFAULT_COMPANION, fullscreenOnTop, sanitizeCompanion, toWinRects, type CompanionSettings } from '@shared/pet/desktop'
import type { PerchRider, WinRect } from '@shared/pet/perch'
import { allowedMedia, mediaPetPose, type MediaKind } from '@shared/pet/media'
import { DesktopHost } from '../../desktop/host'
import type { CompanionContext, CompanionDeps, Mode } from './context'
import { Placement } from './placement'
import { Perching } from './perching'
import { Flight } from './flight'
import { Nap } from './nap'
import { Prank } from './prank'

export type { CompanionDeps } from './context'

const NAP_CHECK_MS = 5000

/**
 * Phase 34: the pet's own behaviour on the desktop: perch on window edges, dangle / toss / land, nap, watch and dance.
 * The decisions are pure (`@shared/pet/perch`, `@shared/pet/toss`, `@shared/pet/desktop`); this folder owns the timers, the window
 * moves and the PowerShell host. It only reads window rects: no titles or names are stored, logged or sent.
 */
export class Companion implements CompanionContext {
  readonly host: DesktopHost
  readonly pos: Placement
  private perching: Perching
  private flight: Flight
  private nap: Nap
  private prank: Prank
  cfg: CompanionSettings = DEFAULT_COMPANION
  mode: Mode = 'free'
  wins: WinRect[] = []
  rider: PerchRider | null = null
  fullscreen = false
  shown = false
  moving = false
  lastMoveAt = 0
  timers: ReturnType<typeof setTimeout>[] = []
  /** As the host reports it, before the toggles and calm mode. */
  private media: MediaKind = 'none'
  private hz = -1
  private napTimer: ReturnType<typeof setInterval> | null = null

  constructor(readonly d: CompanionDeps) {
    this.host = new DesktopHost({ onWins: (l) => this.onWins(l), onMedia: (p) => this.onMedia(p) })
    this.pos = new Placement(d, () => this.mode === 'perched')
    this.perching = new Perching(this, () => this.flight.fall())
    this.flight = new Flight(this, (p) => this.perching.start(p))
    this.nap = new Nap(this, () => this.perching.ride())
    this.prank = new Prank(this, this.perching)
  }

  // ---- settings and lifecycle -------------------------------------------------------------------------------

  setSettings(raw: unknown): void {
    this.cfg = sanitizeCompanion(raw)
    if (!this.canPerch() && this.mode === 'perched') this.perching.drop()
    if (!this.cfg.nap && this.mode === 'napping') this.nap.wake()
    this.applyRates()
    if (this.shown) this.applyFullscreen()
    this.applyPose()
  }

  canPerch(): boolean {
    return this.cfg.perch && this.d.allowPerch()
  }

  /** The pet's size changed: keep the seat on the edge it sits on. */
  onResize(): void {
    if (this.mode === 'perched') this.perching.ride()
  }

  /** Re-evaluate rates, perching and pose after calm / style / pet options changed. */
  refresh(): void {
    if (!this.canPerch() && this.mode === 'perched') this.perching.drop()
    this.applyRates()
    this.applyPose()
  }

  onShow(): void {
    this.shown = true
    this.applyRates()
    this.prank.schedule()
    this.napTimer ??= setInterval(() => {
      this.nap.check()
      this.prank.check()
    }, NAP_CHECK_MS)
    this.applyPose()
  }

  onHide(): void {
    this.shown = false
    this.stopAll()
    if (this.mode === 'mischief') this.d.setOnTop(true)
    this.mode = 'free'
    this.rider = null
    this.fullscreen = false
    this.applyRates() // window polling stops; media goes on for the in-app mascot
    if (this.napTimer) clearInterval(this.napTimer)
    this.napTimer = null
  }

  destroy(): void {
    this.onHide()
    this.host.stop()
  }

  // ---- pet events -------------------------------------------------------------------------------------------

  /** Called by the pet's periodic stroll request. Returns true when the companion handled it (perched somewhere). */
  onWalkRequest(): boolean {
    return this.perching.onWalkRequest()
  }

  onDragStart(): void {
    this.flight.dragStart()
  }

  onDragCancel(): void {
    this.flight.dragCancel()
  }

  onDragMove(): void {
    this.flight.dragMove()
  }

  onDragEnd(): void {
    this.flight.dragEnd()
  }

  /** A click on the pet while she sleeps wakes her without restoring anything else. */
  wakeIfNapping(): boolean {
    if (this.mode !== 'napping') return false
    this.nap.wake()
    return true
  }

  isBusy(): boolean {
    return this.mode !== 'free' && this.mode !== 'perched'
  }

  // ---- window and media events ------------------------------------------------------------------------------

  private onWins(raw: Array<{ id: number; x: number; y: number; w: number; h: number; max: boolean }>): void {
    if (!this.shown) return
    const list = raw.map((r) => {
      const b = screen.screenToDipRect(null, { x: r.x, y: r.y, width: r.w, height: r.h })
      return { id: r.id, x: b.x, y: b.y, w: b.width, h: b.height, max: r.max }
    })
    this.wins = toWinRects(list)
    // A full-screen app on top: the pet steps aside until it is gone.
    this.fullscreen = fullscreenOnTop(this.wins, screen.getAllDisplays().map((d) => d.bounds))
    this.applyFullscreen()
    if (this.mode === 'perched' && this.rider) this.perching.ride()
  }

  private applyFullscreen(): void {
    this.d.hideForFullscreen(this.fullscreen && !(this.cfg.fullscreenStay && this.media === 'video'))
  }

  playing(): MediaKind {
    return allowedMedia(this.cfg, this.media, this.d.calm())
  }

  private onMedia(kind: MediaKind): void {
    this.media = kind
    this.d.setHudMedia(this.playing())
    if (!this.shown) return
    this.applyFullscreen()
    if (this.playing() === 'video') this.nap.wake()
    this.applyPose()
  }

  applyRates(): void {
    const hz = !this.shown ? 0 : this.mode === 'perched' ? (this.moving ? 10 : 4) : 1
    if (hz !== this.hz) {
      this.hz = hz
      this.host.setRate(hz)
    }
    // Also while the pet is hidden: the in-app mascot reacts too.
    const media = this.cfg.fullscreenStay || ((this.cfg.dance || this.cfg.watch) && !this.d.calm())
    if (!media) this.media = 'none' // nothing reports a stop while the poll is off
    this.host.setMedia(media)
    this.d.setHudMedia(this.playing())
  }

  // ---- pose and timers --------------------------------------------------------------------------------------

  applyPose(): void {
    if (!this.shown) return // the beam in / out clips must not be overridden
    switch (this.mode) {
      case 'dragging':
        return this.d.setPose('dangle')
      case 'flying':
        return this.d.setPose(this.d.calm() ? null : 'tossed')
      case 'landing':
        return this.d.setPose('land')
      case 'napping':
        return this.d.setPose(this.nap.pose())
      case 'perched':
        return this.d.setPose(mediaPetPose(this.playing(), true))
      case 'mischief':
        return this.d.setPose(null)
      default:
        return this.d.setPose(mediaPetPose(this.playing(), false))
    }
  }

  clearTimers(): void {
    this.timers.forEach(clearTimeout)
    this.timers = []
  }

  stopAll(): void {
    this.clearTimers()
    this.pos.stopFollow()
    this.flight.stop()
  }
}
