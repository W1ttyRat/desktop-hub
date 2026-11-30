/**
 * PC notifications (phase 16): the mascot reacts when Windows shows a new toast.
 * Only the sending app's id and the toast's numeric id ever cross from the listener; no title, text or
 * image is read, stored or sent anywhere. Pure helpers shared by main (listener), renderer and tests.
 */

export type PcNotifySource = 'outlook' | 'other'

export interface PcNotifySettings {
  /** Master switch. Off by default: it needs Windows' "Notification access" and polls the action center. */
  enabled: boolean
  outlook: boolean
  other: boolean
}

export const DEFAULT_PCNOTIFY: PcNotifySettings = { enabled: false, outlook: true, other: false }

export function sanitizePcNotify(raw: unknown): PcNotifySettings {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const b = (k: keyof PcNotifySettings): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : DEFAULT_PCNOTIFY[k])
  return { enabled: b('enabled'), outlook: b('outlook'), other: b('other') }
}

/** Outlook for Windows ("Microsoft.OutlookForWindows_…!…"), classic Outlook ("…OUTLOOK.EXE") and Office's Outlook. */
export function classifySource(appId: string): PcNotifySource {
  return /outlook|olk/i.test(appId) ? 'outlook' : 'other'
}

export function shouldReact(s: PcNotifySettings, source: PcNotifySource): boolean {
  return s.enabled && s[source]
}

export interface SeenNotification {
  id: number
  app: string
}

/**
 * Turns successive snapshots of the action center into "new" notifications. The first snapshot after a
 * start is only a baseline, so toasts that were already waiting do not make the mascot react.
 */
export class NewNotificationDetector {
  private seen = new Set<number>()
  private primed = false

  push(snapshot: SeenNotification[]): SeenNotification[] {
    const fresh = this.primed ? snapshot.filter((n) => !this.seen.has(n.id)) : []
    this.seen = new Set(snapshot.map((n) => n.id)) // dismissed ones drop out, so a reused id counts as new again
    this.primed = true
    return fresh
  }

  reset(): void {
    this.seen.clear()
    this.primed = false
  }
}

/** One line of the listener's stdout. */
export type ListenerLine =
  | { t: 'status'; value: string }
  | { t: 'poll'; items: SeenNotification[] }
  | { t: 'error'; message: string }

export function parseListenerLine(line: string): ListenerLine | null {
  try {
    const o = JSON.parse(line) as Record<string, unknown>
    if (o.t === 'status' && typeof o.value === 'string') return { t: 'status', value: o.value }
    if (o.t === 'error' && typeof o.message === 'string') return { t: 'error', message: o.message }
    if (o.t === 'poll') {
      // PowerShell's ConvertTo-Json turns a single-element array into a bare object and an empty one into null.
      const raw = Array.isArray(o.items) ? o.items : o.items ? [o.items] : []
      const items = raw.flatMap((i): SeenNotification[] => {
        const r = i as Record<string, unknown> | null
        return r && typeof r.id === 'number' && typeof r.app === 'string' ? [{ id: r.id, app: r.app }] : []
      })
      return { t: 'poll', items }
    }
  } catch {
    /* not JSON: PowerShell noise */
  }
  return null
}

/** What the HUD shows next to the switches. */
export type PcNotifyStatus = 'off' | 'starting' | 'listening' | 'denied' | 'unavailable'

export interface PcNotifyState {
  settings: PcNotifySettings
  status: PcNotifyStatus
}
