import {
  phoneBlock,
  PhoneThrottle,
  RETRY_DELAYS_MS,
  scrubError,
  type PhoneEventKind,
  type PhoneMessage,
  type PhoneResult,
  type PhoneSettings
} from '@shared/notifications/phone'
import type { PhoneSink } from './sink'

export interface PhoneServiceDeps {
  settings: () => PhoneSettings
  /** The stored topic, or null. Secret: only used to build the sink and to scrub errors. */
  topic: () => string | null
  makeSink: (server: string, topic: string) => PhoneSink
  /** HUD not focused, or PC idle long enough. */
  away: () => boolean
  now?: () => Date
  sleep?: (ms: number) => Promise<void>
  onResult: (r: PhoneResult) => void
}

export interface PhoneService {
  /** Fire and forget: filters, dedupes, throttles, then sends with retries. Never throws, never blocks the caller. */
  notify(kind: PhoneEventKind, key: string, build: (hideNames: boolean) => PhoneMessage): void
  /** Ignores every switch (but needs a topic). Resolves with the result. */
  test(): Promise<PhoneResult>
}

export function createPhoneService(d: PhoneServiceDeps): PhoneService {
  const throttle = new PhoneThrottle()
  const now = d.now ?? ((): Date => new Date())
  const sleep = d.sleep ?? ((ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)))

  async function deliver(msg: PhoneMessage, retries: number[]): Promise<PhoneResult> {
    const topic = d.topic()
    const s = d.settings()
    if (!topic) return { at: now().getTime(), ok: false, error: 'No topic set' }
    const sink = d.makeSink(s.server, topic)
    let error = ''
    for (let i = 0; i <= retries.length; i++) {
      if (i > 0) await sleep(retries[i - 1])
      try {
        await sink.send(msg)
        return { at: now().getTime(), ok: true }
      } catch (e) {
        error = scrubError(e, [topic, s.server])
      }
    }
    return { at: now().getTime(), ok: false, error }
  }

  return {
    notify(kind, key, build) {
      try {
        const s = d.settings()
        const t = now()
        if (phoneBlock(s, kind, t.getHours() * 60 + t.getMinutes(), d.away())) return
        if (!d.topic()) return
        if (!throttle.allow(key, kind, s.minGapSec, t.getTime())) return
        void deliver(build(s.hideNames), RETRY_DELAYS_MS)
          .then(d.onResult)
          .catch(() => undefined)
      } catch {
        /* a phone failure must never reach the TaskTracker */
      }
    },
    async test() {
      const r = await deliver({ title: 'Desktop Hub', body: 'Test message: your phone is connected.', priority: 3, tags: ['bell'] }, [])
      d.onResult(r)
      return r
    }
  }
}
