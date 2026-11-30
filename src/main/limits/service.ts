import {
  EMPTY_LIMITS, REFRESH_EVERY_MS, fromUsageResponse, mergeRateLimitEvent, shouldRefresh,
  type LimitsSnapshot, type LimitsView, type RateLimitInfoLike
} from '@shared/metrics/limits'

export interface LimitsDeps {
  load: () => LimitsSnapshot
  save: (s: LimitsSnapshot) => void
  /** The experimental `usage` call on any open session; rejects when no session is open or the call is missing. */
  fetchUsage: () => Promise<unknown>
  hasSession: () => boolean
  hudVisible: () => boolean
  emit: (v: LimitsView) => void
  now?: () => number
  warn?: (msg: string) => void
}

/** Holds one snapshot of the plan limits (numbers and times only). Never spawns a process by itself. */
export class LimitsService {
  private snap: LimitsSnapshot
  private lastCallAt: number | null = null
  private inFlight = false
  private warned = false
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(private d: LimitsDeps) {
    this.snap = d.load()
  }

  private now(): number {
    return (this.d.now ?? Date.now)()
  }

  view(): LimitsView {
    const has = this.d.hasSession()
    return { snapshot: this.snap, canRefresh: has && this.snap.available, refreshNote: has ? null : 'Open a session to refresh your limits.' }
  }

  private set(s: LimitsSnapshot): void {
    this.snap = s
    try {
      this.d.save(s)
    } catch {
      /* cache only */
    }
    this.d.emit(this.view())
  }

  /** A `rate_limit_event` from any session. */
  onEvent(info: RateLimitInfoLike): void {
    const next = mergeRateLimitEvent(this.snap, info, this.now())
    if (next !== this.snap) this.set(next)
  }

  /** Throttled usage call. `force` (the Refresh button) still obeys the 60 s gap. Returns whether a call ran. */
  async refresh(): Promise<boolean> {
    if (this.inFlight || !this.d.hasSession() || !shouldRefresh(this.lastCallAt, this.now())) return false
    this.inFlight = true
    this.lastCallAt = this.now()
    try {
      const raw = await this.d.fetchUsage()
      this.set(fromUsageResponse(raw, this.now(), this.snap))
      this.warned = false
      return true
    } catch (e) {
      // Experimental call missing or failing: run on events alone and say so.
      if (!this.warned) {
        this.warned = true
        this.d.warn?.(`[limits] usage call unavailable, using events only: ${e instanceof Error ? e.message : String(e)}`)
      }
      if (this.snap.asOf !== null && !this.snap.partial) this.set({ ...this.snap, partial: true })
      return false
    } finally {
      this.inFlight = false
    }
  }

  /** Keep fresh every 5 minutes only while the HUD is visible and a session is open. */
  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => {
      if (this.d.hudVisible() && this.d.hasSession()) void this.refresh()
    }, REFRESH_EVERY_MS)
    this.timer.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Session count changed: refresh buttons may flip. */
  sessionsChanged(): void {
    this.d.emit(this.view())
  }
}

export { EMPTY_LIMITS }
