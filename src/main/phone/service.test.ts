import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PHONE, type PhoneMessage, type PhoneResult, type PhoneSettings } from '@shared/notifications/phone'
import { createPhoneService } from './service'
import { mimeWord, ntfySink } from './sink'

const msg = (): PhoneMessage => ({ title: 't', body: 'b', priority: 3, tags: [] })
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

function setup(over: Partial<PhoneSettings> = {}, send = vi.fn().mockResolvedValue(undefined), topic: string | null = 'hub-topic-123') {
  const results: PhoneResult[] = []
  const svc = createPhoneService({
    settings: () => ({ ...DEFAULT_PHONE, enabled: true, onlyWhenAway: false, ...over }),
    topic: () => topic,
    makeSink: () => ({ send }),
    away: () => true,
    now: () => new Date(2026, 0, 1, 12, 0),
    sleep: async () => undefined,
    onResult: (r) => results.push(r)
  })
  return { svc, send, results }
}

describe('phone service', () => {
  it('sends once for the same key', async () => {
    const { svc, send } = setup()
    svc.notify('permission', 'k', msg)
    svc.notify('permission', 'k', msg)
    await flush()
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('respects switches and a missing topic', async () => {
    const a = setup({ events: { ...DEFAULT_PHONE.events, finished: false } })
    a.svc.notify('finished', 'k', msg)
    const b = setup({}, undefined, null)
    b.svc.notify('failed', 'k', msg)
    await flush()
    expect(a.send).not.toHaveBeenCalled()
    expect(b.send).not.toHaveBeenCalled()
  })
  it('retries with backoff then reports a scrubbed failure', async () => {
    const send = vi.fn().mockRejectedValue(new Error('down https://ntfy.sh/hub-topic-123'))
    const { svc, results } = setup({}, send)
    svc.notify('failed', 'k', msg)
    await flush()
    await flush()
    expect(send).toHaveBeenCalledTimes(4)
    expect(results[0].ok).toBe(false)
    expect(results[0].error).not.toMatch(/hub-topic|ntfy/)
  })
  it('a throwing build never escapes', () => {
    const { svc } = setup()
    expect(() =>
      svc.notify('failed', 'k', () => {
        throw new Error('x')
      })
    ).not.toThrow()
  })
  it('test ignores switches', async () => {
    const { svc, send } = setup({ enabled: false })
    expect((await svc.test()).ok).toBe(true)
    expect(send).toHaveBeenCalledTimes(1)
  })
})

describe('ntfySink', () => {
  it('posts body to server/topic with encoded headers', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    await ntfySink('https://ntfy.sh', 'tp-123456', f).send({ title: 'Ä done', body: 'hello', priority: 4, tags: ['x'] })
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('https://ntfy.sh/tp-123456')
    expect(init.body).toBe('hello')
    expect(init.headers.Title).toMatch(/^=\?UTF-8\?B\?/)
    expect(init.headers.Priority).toBe('4')
  })
  it('throws on non-ok', async () => {
    const f = vi.fn().mockResolvedValue({ ok: false, status: 429 })
    await expect(ntfySink('https://ntfy.sh', 'tp-123456', f).send(msg())).rejects.toThrow('429')
  })
  it('mimeWord passes ascii', () => expect(mimeWord('abc')).toBe('abc'))
})
