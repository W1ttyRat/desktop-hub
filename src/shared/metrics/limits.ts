/** Phase 39: claude.ai plan limits (5-hour + weekly). Pure types, reducers and formatters; numbers and times only. */

export interface LimitWindow {
  /** 0-100, or null when the window is known but has no number yet. */
  pct: number | null
  /** Epoch ms, or null. */
  resetsAt: number | null
}

export interface ModelWindow extends LimitWindow {
  label: string
}

export interface ExtraUsage {
  enabled: boolean
  used: number | null
  limit: number | null
  pct: number | null
  currency: string | null
}

export type LimitStatus = 'allowed' | 'allowed_warning' | 'rejected'

export interface LimitsSnapshot {
  /** false: plan limits do not apply (API key, other provider). */
  available: boolean
  plan: string | null
  fiveHour: LimitWindow | null
  sevenDay: LimitWindow | null
  models: ModelWindow[]
  extra: ExtraUsage | null
  /** Worst status the SDK reported last for the 5-hour / weekly window. */
  fiveHourStatus: LimitStatus | null
  sevenDayStatus: LimitStatus | null
  /** True when only `rate_limit_event`s fed this (the experimental usage call failed or is missing). */
  partial: boolean
  /** Epoch ms of the last update, null = never. */
  asOf: number | null
}

export const EMPTY_LIMITS: LimitsSnapshot = {
  available: true,
  plan: null,
  fiveHour: null,
  sevenDay: null,
  models: [],
  extra: null,
  fiveHourStatus: null,
  sevenDayStatus: null,
  partial: false,
  asOf: null
}

/** What the renderer gets: the snapshot plus whether a refresh can run now. */
export interface LimitsView {
  snapshot: LimitsSnapshot
  canRefresh: boolean
  /** Why refresh is off, when it is. */
  refreshNote: string | null
}

const clampPct = (n: unknown): number | null =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null

const isoMs = (s: unknown): number | null => {
  if (typeof s !== 'string') return null
  const t = Date.parse(s)
  return Number.isFinite(t) ? t : null
}

const win = (w: unknown): LimitWindow | null => {
  if (typeof w !== 'object' || w === null) return null
  const o = w as Record<string, unknown>
  return { pct: clampPct(o.utilization), resetsAt: isoMs(o.resets_at) }
}

const str = (v: unknown, max = 60): string | null => (typeof v === 'string' && v ? v.slice(0, max) : null)

/** Map the experimental `usage` response; defensive: the shape may change. */
export function fromUsageResponse(raw: unknown, now: number, prev: LimitsSnapshot = EMPTY_LIMITS): LimitsSnapshot {
  if (typeof raw !== 'object' || raw === null) return prev
  const r = raw as Record<string, unknown>
  const plan = str(r.subscription_type, 30)
  const rl = r.rate_limits
  if (r.rate_limits_available === false || typeof rl !== 'object' || rl === null) {
    return { ...EMPTY_LIMITS, available: r.rate_limits_available === false ? false : prev.available, plan, asOf: now }
  }
  const o = rl as Record<string, unknown>
  const models: ModelWindow[] = []
  const named = (key: string, label: string): void => {
    const w = win(o[key])
    if (w && (w.pct !== null || w.resetsAt !== null)) models.push({ label, ...w })
  }
  named('seven_day_opus', 'Opus')
  named('seven_day_sonnet', 'Sonnet')
  if (Array.isArray(o.model_scoped)) {
    for (const m of o.model_scoped.slice(0, 8)) {
      if (typeof m !== 'object' || m === null) continue
      const mm = m as Record<string, unknown>
      const label = str(mm.display_name, 40)
      if (label) models.push({ label, ...win(mm)! })
    }
  }
  let extra: ExtraUsage | null = null
  const eu = o.extra_usage
  if (typeof eu === 'object' && eu !== null) {
    const e = eu as Record<string, unknown>
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    extra = { enabled: e.is_enabled === true, used: num(e.used_credits), limit: num(e.monthly_limit), pct: clampPct(e.utilization), currency: str(e.currency, 8) }
  }
  return {
    ...prev,
    available: true,
    plan,
    fiveHour: win(o.five_hour) ?? prev.fiveHour,
    sevenDay: win(o.seven_day) ?? prev.sevenDay,
    models,
    extra,
    partial: false,
    asOf: now
  }
}

export interface RateLimitInfoLike {
  status?: unknown
  rateLimitType?: unknown
  utilization?: unknown
  resetsAt?: unknown
}

const STATUSES: LimitStatus[] = ['allowed', 'allowed_warning', 'rejected']

/** Merge one `rate_limit_event`. `utilization` may arrive as 0-1 or 0-100; values <= 1 are scaled. */
export function mergeRateLimitEvent(prev: LimitsSnapshot, info: RateLimitInfoLike, now: number): LimitsSnapshot {
  const type = info.rateLimitType
  const status = STATUSES.includes(info.status as LimitStatus) ? (info.status as LimitStatus) : null
  const u = typeof info.utilization === 'number' && Number.isFinite(info.utilization) ? info.utilization : null
  const pct = u === null ? null : clampPct(u <= 1 ? u * 100 : u)
  // resetsAt is epoch seconds in the SDK; accept ms too.
  const rs = typeof info.resetsAt === 'number' && Number.isFinite(info.resetsAt) ? (info.resetsAt < 1e12 ? info.resetsAt * 1000 : info.resetsAt) : null
  const upd = (w: LimitWindow | null): LimitWindow => ({ pct: pct ?? w?.pct ?? null, resetsAt: rs ?? w?.resetsAt ?? null })
  const base: LimitsSnapshot = { ...prev, available: true, partial: prev.asOf === null ? true : prev.partial, asOf: now }
  if (type === 'five_hour') return { ...base, fiveHour: upd(prev.fiveHour), fiveHourStatus: status ?? prev.fiveHourStatus }
  if (type === 'seven_day') return { ...base, sevenDay: upd(prev.sevenDay), sevenDayStatus: status ?? prev.sevenDayStatus }
  if (type === 'seven_day_opus' || type === 'seven_day_sonnet') {
    const label = type === 'seven_day_opus' ? 'Opus' : 'Sonnet'
    const cur = prev.models.find((m) => m.label === label) ?? null
    const next = { label, ...upd(cur) }
    return { ...base, models: [...prev.models.filter((m) => m.label !== label), next] }
  }
  return prev
}

/** Keep only well-formed numbers and times when reading `limits.json`. */
export function sanitizeSnapshot(raw: unknown): LimitsSnapshot {
  if (typeof raw !== 'object' || raw === null) return EMPTY_LIMITS
  const o = raw as Record<string, unknown>
  const w = (v: unknown): LimitWindow | null => {
    if (typeof v !== 'object' || v === null) return null
    const x = v as Record<string, unknown>
    return { pct: clampPct(x.pct), resetsAt: typeof x.resetsAt === 'number' && Number.isFinite(x.resetsAt) ? x.resetsAt : null }
  }
  const st = (v: unknown): LimitStatus | null => (STATUSES.includes(v as LimitStatus) ? (v as LimitStatus) : null)
  const models: ModelWindow[] = Array.isArray(o.models)
    ? o.models.slice(0, 8).flatMap((m) => {
        const label = typeof m === 'object' && m !== null ? str((m as Record<string, unknown>).label, 40) : null
        const ww = w(m)
        return label && ww ? [{ label, ...ww }] : []
      })
    : []
  const e = o.extra
  let extra: ExtraUsage | null = null
  if (typeof e === 'object' && e !== null) {
    const x = e as Record<string, unknown>
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    extra = { enabled: x.enabled === true, used: num(x.used), limit: num(x.limit), pct: clampPct(x.pct), currency: str(x.currency, 8) }
  }
  return {
    available: o.available !== false,
    plan: str(o.plan, 30),
    fiveHour: w(o.fiveHour),
    sevenDay: w(o.sevenDay),
    models,
    extra,
    fiveHourStatus: st(o.fiveHourStatus),
    sevenDayStatus: st(o.sevenDayStatus),
    partial: o.partial === true,
    asOf: typeof o.asOf === 'number' && Number.isFinite(o.asOf) ? o.asOf : null
  }
}

/** A window whose reset time has passed no longer counts: it reads as 0% until the next update. */
export function expireWindow(w: LimitWindow | null, now: number): LimitWindow | null {
  if (!w) return null
  if (w.resetsAt !== null && w.resetsAt <= now) return { pct: 0, resetsAt: null }
  return w
}

export type LimitLevel = 'ok' | 'high' | 'critical'

/** Colour is never the only signal: each level also has a word. */
export function limitLevel(pct: number | null): LimitLevel {
  if (pct === null) return 'ok'
  if (pct >= 90) return 'critical'
  if (pct >= 75) return 'high'
  return 'ok'
}

export const LEVEL_WORD: Record<LimitLevel, string> = { ok: '', high: 'high', critical: 'almost out' }

/** "1h 12m", "45m", "2d 3h", "under 1m". */
export function formatCountdown(resetsAt: number | null, now: number): string | null {
  if (resetsAt === null) return null
  const ms = resetsAt - now
  if (ms <= 0) return 'now'
  const min = Math.ceil(ms / 60_000)
  if (min < 1) return 'under 1m'
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  return `${m}m`
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const hhmm = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

const sameDay = (a: Date, b: Date): boolean => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** Local clock text: "22:10" today, "tomorrow 09:00", "Fri 09:00" within a week, else "Mon 3 Dec 09:00". */
export function formatResetClock(resetsAt: number | null, now: number): string | null {
  if (resetsAt === null) return null
  const d = new Date(resetsAt)
  const n = new Date(now)
  if (sameDay(d, n)) return hhmm(d)
  const tomorrow = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1)
  if (sameDay(d, tomorrow)) return `tomorrow ${hhmm(d)}`
  const days = (resetsAt - now) / 86_400_000
  if (days > 0 && days < 7) return `${DAYS[d.getDay()]} ${hhmm(d)}`
  return `${DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1} ${hhmm(d)}`
}

/** Short reset text for the compact strip: clock for the 5-hour window, weekday for the week. */
export function formatResetShort(resetsAt: number | null, now: number, kind: 'five' | 'week'): string | null {
  if (resetsAt === null) return null
  if (kind === 'five') return formatResetClock(resetsAt, now)
  const d = new Date(resetsAt)
  return sameDay(d, new Date(now)) ? hhmm(d) : DAYS[d.getDay()]
}

/** "as of 14:02" (today) or "as of Fri 14:02". */
export function formatAsOf(asOf: number | null, now: number): string | null {
  if (asOf === null) return null
  const c = formatResetClock(asOf, now)
  return c ? `as of ${c}` : null
}

/** Seconds a refresh must wait; the service throttles to one usage call per 60 s. */
export const REFRESH_MIN_GAP_MS = 60_000
export const REFRESH_EVERY_MS = 5 * 60_000

export function shouldRefresh(lastCallAt: number | null, now: number): boolean {
  return lastCallAt === null || now - lastCallAt >= REFRESH_MIN_GAP_MS
}

/** True when either window is rejected (the strip then reads "Limit reached"). */
export function rejectedWindow(s: LimitsSnapshot, now: number): { kind: 'five' | 'week'; resetsAt: number | null } | null {
  if (s.fiveHourStatus === 'rejected' && !(s.fiveHour?.resetsAt != null && s.fiveHour.resetsAt <= now)) return { kind: 'five', resetsAt: s.fiveHour?.resetsAt ?? null }
  if (s.sevenDayStatus === 'rejected' && !(s.sevenDay?.resetsAt != null && s.sevenDay.resetsAt <= now)) return { kind: 'week', resetsAt: s.sevenDay?.resetsAt ?? null }
  return null
}
