import { app, powerMonitor, screen, type BrowserWindow } from 'electron'
import { mayMischief, mischiefGap } from '@shared/mischief'
import { playPrank } from './mischief'
import { DEFAULT_COMPANION, fullscreenOnTop, sanitizeCompanion, shouldNap, toWinRects, type CompanionSettings } from '@shared/desktop'
import { PerchRider, canPerchOn, freeSpans, pickPerch, type Area, type Perch, type WinRect } from '@shared/perch'
import { releaseVelocity, startBody, stepToss, type Body, type Sample, type Surface } from '@shared/toss'
import { petGeo, specOf } from '@shared/sprites'
import { allowedMedia, mediaPetPose, type MediaKind } from '@shared/media'
import type { Pose } from '@shared/pose'
import { sanitizeNotify } from '@shared/tasks'
import { settings } from '../store/settings'
import { DesktopHost } from '../desktop/host'

type Mode = 'free' | 'perched' | 'dragging' | 'flying' | 'landing' | 'napping' | 'mischief'
type Pt = { x: number; y: number }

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

const FOLLOW_MS = 30
const FLY_MS = 16
const NAP_CHECK_MS = 5000
const PRANK_LIMIT_MS = 20_000
const LAND_MS = (specOf('land').frames / specOf('land').fps) * 1000 + 60
const LAYDOWN_MS = (specOf('laydown').frames / specOf('laydown').fps) * 1000

/**
 * Phase 34: the pet's own behaviour on the desktop: perch on window edges, dangle / toss / land, nap, watch and dance.
 * The decisions are pure (`@shared/perch`, `@shared/toss`, `@shared/desktop`); this owns the timers, the window moves
 * and the PowerShell host. It only reads window rects: no titles or names are stored, logged or sent.
 */
export class Companion {
  private cfg: CompanionSettings = DEFAULT_COMPANION
  private host: DesktopHost
  private mode: Mode = 'free'
  private wins: WinRect[] = []
  private rider: PerchRider | null = null
  /** As the host reports it, before the toggles and calm mode. */
  private media: MediaKind = 'none'
  private fullscreen = false
  private shown = false
  private hz = -1
  private target: Pt | null = null
  private follow: ReturnType<typeof setInterval> | null = null
  private fly: ReturnType<typeof setInterval> | null = null
  private napTimer: ReturnType<typeof setInterval> | null = null
  private timers: ReturnType<typeof setTimeout>[] = []
  private samples: Sample[] = []
  private body: Body | null = null
  private lastFly = 0
  private lastMoveAt = 0
  private napSince = 0
  private moving = false
  private nextPrankAt = 0

  constructor(private d: CompanionDeps) {
    this.host = new DesktopHost({ onWins: (l) => this.onWins(l), onMedia: (p) => this.onMedia(p) })
  }

  // ---- settings and lifecycle -------------------------------------------------------------------------------

  setSettings(raw: unknown): void {
    this.cfg = sanitizeCompanion(raw)
    if (!this.canPerch() && this.mode === 'perched') this.dropFromPerch()
    if (!this.cfg.nap && this.mode === 'napping') this.wake()
    this.applyRates()
    if (this.shown) this.applyFullscreen()
    this.applyPose()
  }

  private canPerch(): boolean {
    return this.cfg.perch && this.d.allowPerch()
  }

  /** The pet's size changed: keep the seat on the edge it sits on. */
  onResize(): void {
    if (this.mode === 'perched') this.ride()
  }

  /** Re-evaluate rates, perching and pose after calm / style / pet options changed. */
  refresh(): void {
    if (!this.canPerch() && this.mode === 'perched') this.dropFromPerch()
    this.applyRates()
    this.applyPose()
  }

  onShow(): void {
    this.shown = true
    this.applyRates()
    this.nextPrankAt = Date.now() + this.prankGap()
    this.napTimer ??= setInterval(() => {
      this.napCheck()
      this.prankCheck()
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

  // ---- window and media events ------------------------------------------------------------------------------

  private areas(): Area[] {
    return screen.getAllDisplays().map((d) => d.workArea)
  }
  private figureH(): number {
    return this.d.size()
  }
  private geo(facing: 1 | -1 = 1): ReturnType<typeof petGeo> {
    return petGeo(this.d.size(), this.figureH(), facing)
  }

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
    if (this.mode === 'perched' && this.rider) this.ride()
  }

  private applyFullscreen(): void {
    this.d.hideForFullscreen(this.fullscreen && !(this.cfg.fullscreenStay && this.media === 'video'))
  }

  private playing(): MediaKind {
    return allowedMedia(this.cfg, this.media, this.d.calm())
  }

  private onMedia(kind: MediaKind): void {
    this.media = kind
    this.d.setHudMedia(this.playing())
    if (!this.shown) return
    this.applyFullscreen()
    if (this.playing() === 'video') this.wake()
    this.applyPose()
  }

  private applyRates(): void {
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

  // ---- pose -------------------------------------------------------------------------------------------------

  private applyPose(): void {
    if (!this.shown) return // the beam in / out clips must not be overridden
    switch (this.mode) {
      case 'dragging':
        return this.d.setPose('dangle')
      case 'flying':
        return this.d.setPose(this.d.calm() ? null : 'tossed')
      case 'landing':
        return this.d.setPose('land')
      case 'napping':
        return this.d.setPose(Date.now() - this.napSince >= LAYDOWN_MS ? 'laydown_sleep' : 'laydown')
      case 'perched':
        return this.d.setPose(mediaPetPose(this.playing(), true))
      case 'mischief':
        return this.d.setPose(null)
      default:
        return this.d.setPose(mediaPetPose(this.playing(), false))
    }
  }

  // ---- window placement ---------------------------------------------------------------------------------------

  private facing(): 1 | -1 {
    return 1
  }

  private winPos(): Pt | null {
    const w = this.d.win()
    if (!w || w.isDestroyed()) return null
    const [x, y] = w.getPosition()
    return { x, y }
  }

  private place(p: Pt): void {
    const w = this.d.win()
    if (w && !w.isDestroyed()) w.setBounds({ x: Math.round(p.x), y: Math.round(p.y), width: this.d.size(), height: this.d.size() })
  }

  private feetOf(p: Pt): Pt {
    const g = this.geo(this.facing())
    return { x: p.x + g.feet.x, y: p.y + g.feet.y }
  }
  private fromFeet(f: Pt): Pt {
    const g = this.geo(this.facing())
    return { x: f.x - g.feet.x, y: f.y - g.feet.y }
  }
  private fromSeat(s: Pt): Pt {
    const g = this.geo(this.facing())
    return { x: s.x - g.seat.x, y: s.y - g.seat.y }
  }

  private clearTimers(): void {
    this.timers.forEach(clearTimeout)
    this.timers = []
  }
  private stopFollow(): void {
    if (this.follow) clearInterval(this.follow)
    this.follow = null
  }
  private stopFly(): void {
    if (this.fly) clearInterval(this.fly)
    this.fly = null
    this.body = null
  }
  private stopAll(): void {
    this.clearTimers()
    this.stopFollow()
    this.stopFly()
  }

  /** Glide the window to `target` (the seat moves at ~4-10 Hz, the pet should not jerk). */
  private glideTo(target: Pt): void {
    this.target = target
    if (this.follow) return
    this.follow = setInterval(() => {
      const cur = this.winPos()
      if (!cur || !this.target || this.mode !== 'perched') return this.stopFollow()
      const dx = this.target.x - cur.x
      const dy = this.target.y - cur.y
      if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) {
        this.place(this.target)
        return this.stopFollow()
      }
      this.place({ x: cur.x + dx * 0.4, y: cur.y + dy * 0.4 })
    }, FOLLOW_MS)
  }

  // ---- perching -----------------------------------------------------------------------------------------------

  private opts(): { figureH: number } {
    return { figureH: this.figureH() }
  }

  private ride(): void {
    if (!this.rider) return
    const r = this.rider.update(this.wins, this.areas(), this.opts(), Date.now())
    if (r.kind === 'fall') {
      this.rider = null
      if (r.reason === 'maximized') return this.zapAway()
      return this.dropFromPerch()
    }
    const t = this.fromSeat(r.seat)
    const cur = this.winPos()
    const moved = !cur || Math.hypot(cur.x - t.x, cur.y - t.y) > 1.5
    if (moved) this.lastMoveAt = Date.now()
    const wasMoving = this.moving
    this.moving = Date.now() - this.lastMoveAt < 1500
    if (wasMoving !== this.moving) this.applyRates()
    if (this.mode === 'napping') return
    this.glideTo(t)
  }

  private startPerch(p: Perch): void {
    this.rider = new PerchRider(p)
    this.mode = 'perched'
    this.lastMoveAt = Date.now()
    this.applyRates()
    this.applyPose()
    this.ride()
  }

  /** Called by the pet's periodic stroll request. Returns true when the companion handled it (perched somewhere). */
  onWalkRequest(): boolean {
    if (this.mode === 'mischief' || this.mode === 'napping' || this.mode === 'dragging' || this.mode === 'flying' || this.mode === 'landing') return true
    if (!this.canPerch()) return false
    const calm = this.d.calm()
    if (this.mode === 'perched') {
      const r = Math.random()
      if (r < 0.35) {
        const id = this.rider?.perch.id
        // another window if there is one, else a new spot along the same edge
        return this.hopToWindow(id) || this.hopToWindow(undefined, id) || true
      }
      if (r < 0.5) {
        this.dropFromPerch()
        return true
      }
      return true // stays put
    }
    if (Math.random() < (calm ? 0.35 : 0.6)) return this.hopToWindow()
    return false
  }

  private hopToWindow(avoid?: number, only?: number): boolean {
    const home = this.d.homeAreas()
    const p = pickPerch(this.wins, home, this.opts(), Math.random(), Math.random(), avoid, only)
    if (!p) return false
    const win = this.wins.find((w) => w.id === p.id)
    // A window spanning two monitors must not carry the pet off its preferred one.
    if (!win || !home.some((a) => win.x + p.offset >= a.x && win.x + p.offset <= a.x + a.width)) return false
    const target = this.fromSeat({ x: win.x + p.offset, y: win.y })
    const prev = this.mode
    this.rider = null
    this.mode = 'free'
    this.stopFollow()
    const ok = this.d.zapTo(target, () => {
      if (this.mode === 'free' && prev !== 'dragging') this.startPerch(p)
    })
    if (!ok) {
      this.mode = prev
      return false
    }
    this.applyPose()
    return true
  }

  private zapAway(): void {
    // Maximized window: jump to the taskbar (bottom of the work area under the current spot).
    const cur = this.winPos()
    const area = this.areaAt(cur ? this.feetOf(cur) : { x: 0, y: 0 })
    if (!cur || !area) return this.dropFromPerch()
    const f = this.feetOf(cur)
    this.mode = 'free'
    this.stopFollow()
    const ok = this.d.zapTo(this.fromFeet({ x: f.x, y: area.y + area.height }), () => this.applyPose())
    if (!ok) this.dropFromPerch()
    this.applyRates()
    this.applyPose()
  }

  private areaAt(p: Pt): Area | null {
    const as = this.areas()
    return as.find((a) => p.x >= a.x && p.x <= a.x + a.width) ?? as[0] ?? null
  }

  private dropFromPerch(): void {
    this.rider = null
    const cur = this.winPos()
    if (!cur) return
    this.startFlight(this.feetOf(cur), { vx: 0, vy: 0 })
  }

  // ---- drag, toss, land ---------------------------------------------------------------------------------------

  onDragStart(): void {
    this.stopAll()
    if (this.mode === 'mischief') this.d.setOnTop(true)
    this.rider = null
    this.mode = 'dragging'
    this.samples = []
    this.moving = false
    this.applyRates()
    this.applyPose()
  }

  onDragMove(): void {
    if (this.mode !== 'dragging') return
    const c = screen.getCursorScreenPoint()
    this.samples.push({ x: c.x, y: c.y, t: Date.now() })
    if (this.samples.length > 12) this.samples.shift()
  }

  /** Release: the pet flies with the measured velocity. */
  onDragEnd(): void {
    if (this.mode !== 'dragging') return
    const cur = this.winPos()
    if (!cur) return
    this.startFlight(this.feetOf(cur), releaseVelocity(this.samples))
  }

  private surfaces(): Surface[] {
    const out: Surface[] = this.areas().map((a) => ({ y: a.y + a.height, x0: a.x, x1: a.x + a.width }))
    if (this.canPerch()) {
      for (const w of this.wins) {
        if (!canPerchOn(w, this.areas(), this.opts())) continue
        for (const [s, e] of freeSpans(w, this.wins)) out.push({ winId: w.id, y: w.y, x0: s, x1: e })
      }
    }
    return out
  }

  private startFlight(feet: Pt, v: { vx: number; vy: number }): void {
    this.stopAll()
    this.mode = 'flying'
    const calm = this.d.calm()
    this.body = startBody(feet, v, calm)
    this.lastFly = Date.now()
    const as = this.areas()
    const bounds = {
      x0: Math.min(...as.map((a) => a.x)),
      x1: Math.max(...as.map((a) => a.x + a.width)),
      top: Math.min(...as.map((a) => a.y)) + this.figureH() * 0.9
    }
    const surfaces = this.surfaces()
    this.applyRates()
    this.applyPose()
    this.fly = setInterval(() => {
      if (!this.body) return this.stopFly()
      const now = Date.now()
      const dt = Math.min(0.05, (now - this.lastFly) / 1000)
      this.lastFly = now
      const r = stepToss(this.body, dt, { bounds, surfaces, calm })
      this.body = r.body
      this.place(this.fromFeet({ x: r.body.x, y: r.body.y }))
      if (r.landed) {
        const s = r.landed
        this.stopFly()
        this.land(s)
      }
    }, FLY_MS)
  }

  private land(s: Surface): void {
    this.mode = 'landing'
    this.applyPose()
    this.timers.push(
      setTimeout(() => {
        if (this.mode !== 'landing') return
        const w = this.winPos()
        if (w) settings().set('petPosition', { x: Math.round(w.x), y: Math.round(w.y), size: this.d.size() })
        const win = s.winId !== undefined ? this.wins.find((x) => x.id === s.winId) : undefined
        if (win && this.canPerch()) {
          const f = this.winPos() ? this.feetOf(this.winPos() as Pt) : null
          if (f) return this.startPerch({ id: win.id, offset: Math.round(f.x - win.x) })
        }
        this.mode = 'free'
        this.applyRates()
        this.applyPose()
      }, LAND_MS)
    )
  }

  // ---- mischief (phase 72) --------------------------------------------------------------------------------------

  private prankGap(): number {
    // Dev only: a short fixed gap, so mischief can be checked without waiting minutes.
    const test = app.isPackaged ? 0 : Number(process.env.HUB_MISCHIEF_S) * 1000
    return test > 0 ? test : mischiefGap(Math.random())
  }

  private mayPrank(atRest: boolean): boolean {
    return mayMischief({
      enabled: this.cfg.mischief,
      calm: this.d.calm(),
      atRest,
      free: this.shown && this.d.visible() && this.d.allowPerch(),
      fullscreen: this.fullscreen,
      watching: this.playing() === 'video',
      idleS: powerMonitor.getSystemIdleTime()
    })
  }

  private prankCheck(): void {
    if (Date.now() < this.nextPrankAt || !this.mayPrank(this.mode === 'free' || this.mode === 'perched')) return
    const win = this.d.win()
    const from = this.winPos()
    if (!win || !from) return
    const before = this.mode
    const perch = this.rider
    this.stopFollow()
    this.mode = 'mischief'
    this.rider = null
    const started = playPrank({
      host: this.host,
      size: this.d.size(),
      from,
      wins: this.wins,
      petHandle: Number(win.getNativeWindowHandle().readBigUInt64LE(0)),
      zapTo: (pos, done) => this.d.zapTo(pos, () => (this.mode === 'mischief' ? done() : undefined)),
      place: (p) => this.place(p),
      setOnTop: (on) => this.d.setOnTop(on),
      face: (dir) => this.d.setPose(null, dir),
      still: () => this.mode === 'mischief' && this.mayPrank(true),
      later: (fn, ms) => this.timers.push(setTimeout(() => (this.mode === 'mischief' ? fn() : undefined), ms)),
      done: () => this.endPrank(perch)
    })
    if (!started) {
      this.mode = before
      this.rider = perch
      return
    }
    this.nextPrankAt = Date.now() + this.prankGap()
    // A jump cut short (the pet options or size changed) never calls back, so no prank may last for ever.
    this.timers.push(
      setTimeout(() => {
        if (this.mode !== 'mischief') return
        this.d.setOnTop(true)
        this.mode = 'free'
        this.applyRates()
        this.applyPose()
      }, PRANK_LIMIT_MS)
    )
    this.applyPose()
  }

  /** Back to how the pet was. Perching may have been ruled out meanwhile: then it drops, or stays put when locked. */
  private endPrank(perch: PerchRider | null): void {
    this.clearTimers()
    const back = this.canPerch() ? perch : null
    this.mode = back ? 'perched' : 'free'
    this.rider = back
    this.applyPose()
    if (back) this.ride()
    else if (perch && !this.d.locked()) this.dropFromPerch()
    this.applyRates()
  }

  // ---- nap ----------------------------------------------------------------------------------------------------

  private napCheck(): void {
    if (!this.shown || !this.d.visible()) return
    if (this.mode !== 'napping' && this.playing() === 'video') return // watching: no input is expected
    const idle = powerMonitor.getSystemIdleTime()
    if (this.mode === 'napping') {
      if (idle < 2 && Date.now() - this.napSince > 2500) this.wake()
      else if (this.mode === 'napping') this.applyPose() // laydown → laydown_sleep once the clip is over
      return
    }
    if (this.mode !== 'free' && this.mode !== 'perched') return
    const now = new Date()
    const quiet = sanitizeNotify(settings().get('notify')).quiet
    if (!shouldNap(this.cfg, idle, now.getHours() * 60 + now.getMinutes(), quiet)) return
    this.lieDown()
  }

  private lieDown(): void {
    const cur = this.winPos()
    if (!cur) return
    if (this.mode === 'perched' && this.rider) {
      // lie along the window edge: the feet line sits on the edge where the seat was
      const seat = { x: cur.x + this.geo().seat.x, y: cur.y + this.geo().seat.y }
      this.stopFollow()
      this.place(this.fromFeet(seat))
    }
    this.mode = 'napping'
    this.napSince = Date.now()
    this.applyPose()
  }

  private wake(): void {
    if (this.mode !== 'napping') return
    const perch = this.rider
    this.mode = 'free'
    this.applyPose()
    if (perch) {
      this.mode = 'perched'
      this.ride()
    } else this.applyRates()
    this.applyPose()
  }

  /** A click on the pet while she sleeps wakes her without restoring anything else. */
  wakeIfNapping(): boolean {
    if (this.mode !== 'napping') return false
    this.wake()
    return true
  }

  isBusy(): boolean {
    return this.mode !== 'free' && this.mode !== 'perched'
  }
}
