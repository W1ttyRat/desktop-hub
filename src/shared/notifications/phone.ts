/** Phone notifications (phase 28): contracts + pure helpers (settings, formatting, throttling) shared by main and renderer. */
import { inQuietHours, sanitizeNotify, type QuietHours, type Task, type ToastKind } from './tasks'

export type PhoneEventKind = ToastKind | 'briefing' | 'report'

export interface PhoneSettings {
  /** Master switch; off by default. */
  enabled: boolean
  events: Record<PhoneEventKind, boolean>
  /** Replace project names with "A project" in the message. */
  hideNames: boolean
  quiet: QuietHours
  /** Minimum seconds between two phone messages (permission requests ignore it). */
  minGapSec: number
  /** Only send while the HUD is not focused or the PC has been idle for a while. */
  onlyWhenAway: boolean
  /** ntfy server base URL (https). The topic is the secret and lives in safeStorage, never here. */
  server: string
}

export const DEFAULT_SERVER = 'https://ntfy.sh'

export const DEFAULT_PHONE: PhoneSettings = {
  enabled: false,
  events: { permission: true, finished: true, failed: true, briefing: false, report: false },
  hideNames: false,
  quiet: { enabled: false, from: '22:00', to: '08:00' },
  minGapSec: 30,
  onlyWhenAway: true,
  server: DEFAULT_SERVER
}

export const EVENT_KINDS: PhoneEventKind[] = ['permission', 'finished', 'failed', 'briefing', 'report']

export interface PhoneResult {
  at: number
  ok: boolean
  /** Short, secret-free reason when not ok. */
  error?: string
}

/** What the renderer sees: never the topic itself, only whether one is stored. */
export interface PhoneState {
  settings: PhoneSettings
  hasTopic: boolean
  last: PhoneResult | null
}

/** https only (plain http just for a local server); returns the origin without trailing slash or null. */
export function normalizeServer(v: unknown): string | null {
  if (typeof v !== 'string') return null
  try {
    const u = new URL(v.trim())
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null
    if (u.username || u.password) return null
    return u.origin
  } catch {
    return null
  }
}

export function sanitizePhone(v: unknown): PhoneSettings {
  const r = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
  const ev = typeof r.events === 'object' && r.events !== null ? (r.events as Record<string, unknown>) : {}
  const bool = (x: unknown, d: boolean): boolean => (typeof x === 'boolean' ? x : d)
  // Reuse the toast sanitizer for the quiet-hours shape.
  const quiet = sanitizeNotify({ quiet: r.quiet }).quiet
  const gap = typeof r.minGapSec === 'number' && Number.isFinite(r.minGapSec) ? Math.round(r.minGapSec) : DEFAULT_PHONE.minGapSec
  const events = { ...DEFAULT_PHONE.events }
  for (const k of EVENT_KINDS) events[k] = bool(ev[k], DEFAULT_PHONE.events[k])
  return {
    enabled: bool(r.enabled, DEFAULT_PHONE.enabled),
    events,
    hideNames: bool(r.hideNames, DEFAULT_PHONE.hideNames),
    quiet,
    minGapSec: Math.min(3600, Math.max(0, gap)),
    onlyWhenAway: bool(r.onlyWhenAway, DEFAULT_PHONE.onlyWhenAway),
    server: normalizeServer(r.server) ?? DEFAULT_SERVER
  }
}

/** Topics are the shared secret: 6–120 chars of the set ntfy allows. */
export const validTopic = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{6,120}$/.test(t)

export type PhoneBlock = 'disabled' | 'switch' | 'quiet' | 'present' | null

/** Why a phone message would not be sent right now (null = send it). `away` = HUD not focused or PC idle. */
export function phoneBlock(s: PhoneSettings, kind: PhoneEventKind, minuteOfDay: number, away: boolean): PhoneBlock {
  if (!s.enabled) return 'disabled'
  if (!s.events[kind]) return 'switch'
  if (inQuietHours(s.quiet, minuteOfDay)) return 'quiet'
  if (s.onlyWhenAway && !away) return 'present'
  return null
}

export interface PhoneMessage {
  title: string
  body: string
  /** ntfy priority 1–5. */
  priority: 3 | 4 | 5
  tags: string[]
}

const SECRETISH = /(sk-ant-[\w-]+|[A-Za-z]:\\[^\s]*|\/[\w.-]+\/[^\s]*)/g
/** Short text only: one line, no paths or key-like strings, clipped. */
export function safeLine(s: string, max = 80): string {
  const one = s.replace(SECRETISH, '…').replace(/\s+/g, ' ').trim()
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one
}

export const HIDDEN_NAME = 'A project'

/** Message for a task event. With `hideNames` only the event type is sent. */
export function taskMessage(kind: ToastKind, t: Task, hideNames: boolean): PhoneMessage {
  const name = hideNames ? HIDDEN_NAME : safeLine(t.name, 40)
  const what = t.kind === 'script' ? 'A script' : 'A session'
  const subject = hideNames ? `${what} (${name.toLowerCase()})` : t.kind === 'script' ? `${name}: script` : name
  if (kind === 'permission') {
    return { title: hideNames ? 'Needs you' : `${name} needs you`, body: hideNames ? 'A session is waiting for permission' : `Allow ${safeLine(t.permission?.toolName ?? 'a tool', 30)}?`, priority: 5, tags: ['lock'] }
  }
  if (kind === 'failed') return { title: `${subject} failed`, body: hideNames ? 'Open Desktop Hub to look' : safeLine(t.summary), priority: 4, tags: ['x'] }
  return { title: `${subject} finished`, body: hideNames ? 'Done' : safeLine(t.summary), priority: 3, tags: ['white_check_mark'] }
}

export const reportMessage = (kind: 'briefing' | 'report', summary: string, hideNames: boolean): PhoneMessage => ({
  title: kind === 'briefing' ? 'Morning briefing' : 'Needs your attention',
  body: hideNames ? 'Open Desktop Hub to read it' : safeLine(summary, 120),
  priority: 3,
  tags: [kind === 'briefing' ? 'sunrise' : 'bell']
})

/** Dedupe + minimum-gap gate. `permission` ignores the gap (it blocks work) but still dedupes by key. */
export class PhoneThrottle {
  private lastSent = -Infinity
  private seen = new Map<string, number>()
  constructor(private readonly dedupeMs = 10 * 60_000) {}

  /** True if the message may go out now; records it when so. */
  allow(key: string, kind: PhoneEventKind, minGapSec: number, now: number): boolean {
    for (const [k, at] of this.seen) if (now - at > this.dedupeMs) this.seen.delete(k)
    if (this.seen.has(key)) return false
    if (kind !== 'permission' && now - this.lastSent < minGapSec * 1000) return false
    this.seen.set(key, now)
    this.lastSent = now
    return true
  }
}

/** Retry delays after a failed send (ms); the first attempt has none. */
export const RETRY_DELAYS_MS = [2_000, 10_000, 30_000]

/** Error text safe to store/show: no topic, no URL. */
export function scrubError(e: unknown, secrets: string[]): string {
  let m = e instanceof Error ? e.message : String(e)
  for (const s of secrets) if (s) m = m.split(s).join('…')
  m = m.replace(/https?:\/\/\S+/g, '…')
  return safeLine(m, 100) || 'send failed'
}
