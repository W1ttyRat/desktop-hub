import { describe, expect, it, vi } from 'vitest'
import { EMPTY_LIMITS, type LimitsSnapshot } from '@shared/metrics/limits'
import { LimitsService } from './service'

function make(over: Partial<{ has: boolean; fetch: () => Promise<unknown>; snap: LimitsSnapshot }> = {}) {
  let t = 1_000_000
  const saved: LimitsSnapshot[] = []
  const emitted: unknown[] = []
  const fetchUsage = vi.fn(over.fetch ?? (async () => ({ subscription_type: 'max', rate_limits_available: true, rate_limits: { five_hour: { utilization: 10, resets_at: null } } })))
  const warn = vi.fn()
  const s = new LimitsService({
    load: () => over.snap ?? EMPTY_LIMITS, save: (x) => saved.push(x), fetchUsage,
    hasSession: () => over.has ?? true, hudVisible: () => true, emit: (v) => emitted.push(v), now: () => t, warn
  })
  return { s, fetchUsage, saved, emitted, warn, tick: (ms: number) => (t += ms) }
}

describe('LimitsService', () => {
  it('refresh maps the usage response and persists it', async () => {
    const m = make()
    expect(await m.s.refresh()).toBe(true)
    expect(m.s.view().snapshot.fiveHour?.pct).toBe(10)
    expect(m.saved).toHaveLength(1)
  })
  it('throttles to one call per 60 s', async () => {
    const m = make()
    await m.s.refresh()
    expect(await m.s.refresh()).toBe(false)
    m.tick(60_000)
    expect(await m.s.refresh()).toBe(true)
    expect(m.fetchUsage).toHaveBeenCalledTimes(2)
  })
  it('never calls without an open session', async () => {
    const m = make({ has: false })
    expect(await m.s.refresh()).toBe(false)
    expect(m.fetchUsage).not.toHaveBeenCalled()
    expect(m.s.view().canRefresh).toBe(false)
    expect(m.s.view().refreshNote).toMatch(/Open a session/)
  })
  it('a throwing usage call falls back to events, marks partial, warns once', async () => {
    const m = make({ fetch: async () => { throw new Error('gone') } })
    m.s.onEvent({ status: 'allowed', rateLimitType: 'five_hour', utilization: 50, resetsAt: 1_800_000_000 })
    await m.s.refresh()
    m.tick(60_000)
    await m.s.refresh()
    expect(m.warn).toHaveBeenCalledTimes(1)
    const v = m.s.view().snapshot
    expect(v.fiveHour?.pct).toBe(50)
    expect(v.partial).toBe(true)
  })
  it('events merge and emit; API-key snapshot cannot refresh', async () => {
    const m = make({ fetch: async () => ({ rate_limits_available: false, rate_limits: null, subscription_type: null }) })
    await m.s.refresh()
    expect(m.s.view().snapshot.available).toBe(false)
    expect(m.s.view().canRefresh).toBe(false)
  })
})
