import type { PhoneMessage } from '@shared/notifications/phone'

/** A place a short message can be pushed to. ntfy is the default; others (Pushover, Telegram) can implement this. */
export interface PhoneSink {
  send(msg: PhoneMessage): Promise<void>
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number }>

/** ntfy: one HTTPS POST of the body to <server>/<topic>, text in headers (JSON publish would put the topic in the body). */
export function ntfySink(server: string, topic: string, fetchFn: FetchLike = fetch as unknown as FetchLike): PhoneSink {
  return {
    async send(msg) {
      const ctl = new AbortController()
      const t = setTimeout(() => ctl.abort(), 10_000)
      try {
        const res = await fetchFn(`${server}/${topic}`, {
          method: 'POST',
          // Headers must be latin-1 safe; ntfy accepts RFC 2047 encoded values.
          headers: { Title: mimeWord(msg.title), Priority: String(msg.priority), Tags: msg.tags.join(',') },
          body: msg.body,
          signal: ctl.signal
        })
        if (!res.ok) throw new Error(`server answered ${res.status}`)
      } finally {
        clearTimeout(t)
      }
    }
  }
}

/** RFC 2047 "=?UTF-8?B?…?=" for non-ASCII header values; plain ASCII passes through. */
export function mimeWord(s: string): string {
  // eslint-disable-next-line no-control-regex
  return /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`
}
