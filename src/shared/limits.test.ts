import { describe, expect, it } from 'vitest'
import {
  EMPTY_LIMITS, expireWindow, formatAsOf, formatCountdown, formatResetClock, formatResetShort, fromUsageResponse,
  limitLevel, mergeRateLimitEvent, rejectedWindow, sanitizeSnapshot, shouldRefresh
} from './limits'

const NOW = new Date(2026, 10, 24, 14, 0, 0).getTime() // Tue 24 Nov 2026 14:00 local

describe('fromUsageResponse', () => {
  it('maps windows, per-model rows, extra usage and plan', () => {
    const s = fromUsageResponse(
      {
        subscription_type: 'max',
        rate_limits_available: true,
        rate_limits: {
          five_hour: { utilization: 42, resets_at: '2026-11-24T20:10:00Z' },
          seven_day: { utilization: 18.5, resets_at: null },
          seven_day_opus: { utilization: 3, resets_at: '2026-11-28T09:00:00Z' },
          seven_day_sonnet: null,
          model_scoped: [{ display_name: 'Fable', utilization: 7, resets_at: null }],
          extra_usage: { is_enabled: true, monthly_limit: 50, used_credits: 12, utilization: 24, currency: 'USD' }
        }
      },
      NOW
    )
    expect(s.available).toBe(true)
    expect(s.plan).toBe('max')
    expect(s.fiveHour?.pct).toBe(42)
    expect(s.fiveHour?.resetsAt).toBe(Date.parse('2026-11-24T20:10:00Z'))
    expect(s.sevenDay).toEqual({ pct: 18.5, resetsAt: null })
    expect(s.models.map((m) => m.label)).toEqual(['Opus', 'Fable'])
    expect(s.extra).toEqual({ enabled: true, used: 12, limit: 50, pct: 24, currency: 'USD' })
    expect(s.partial).toBe(false)
    expect(s.asOf).toBe(NOW)
  })

  it('API-key sessions are "not available", never a fake zero', () => {
    const s = fromUsageResponse({ subscription_type: null, rate_limits_available: false, rate_limits: null }, NOW)
    expect(s.available).toBe(false)
    expect(s.fiveHour).toBeNull()
    expect(s.sevenDay).toBeNull()
  })

  it('null windows, bad numbers and junk do not throw', () => {
    const s = fromUsageResponse({ rate_limits_available: true, rate_limits: { five_hour: { utilization: 'x', resets_at: 'nope' }, seven_day: null } }, NOW)
    expect(s.fiveHour).toEqual({ pct: null, resetsAt: null })
    expect(s.sevenDay).toBeNull()
    expect(fromUsageResponse(null, NOW)).toBe(EMPTY_LIMITS)
    expect(fromUsageResponse({ rate_limits_available: true, rate_limits: { five_hour: { utilization: 250, resets_at: null } } }, NOW).fiveHour?.pct).toBe(100)
  })
})

describe('mergeRateLimitEvent', () => {
  it('merges one window and keeps the other; marks partial when nothing else was known', () => {
    const a = mergeRateLimitEvent(EMPTY_LIMITS, { status: 'allowed', rateLimitType: 'five_hour', utilization: 0.6, resetsAt: 1_800_000_000 }, NOW)
    expect(a.fiveHour).toEqual({ pct: 60, resetsAt: 1_800_000_000_000 })
    expect(a.partial).toBe(true)
    const b = mergeRateLimitEvent(a, { status: 'allowed_warning', rateLimitType: 'seven_day', utilization: 81 }, NOW + 1)
    expect(b.sevenDay?.pct).toBe(81)
    expect(b.sevenDayStatus).toBe('allowed_warning')
    expect(b.fiveHour).toEqual(a.fiveHour)
  })

  it('a later event without numbers keeps the old numbers', () => {
    const a = mergeRateLimitEvent(EMPTY_LIMITS, { status: 'allowed', rateLimitType: 'five_hour', utilization: 30, resetsAt: 1_800_000_000 }, NOW)
    const b = mergeRateLimitEvent(a, { status: 'rejected', rateLimitType: 'five_hour' }, NOW + 5)
    expect(b.fiveHour?.pct).toBe(30)
    expect(b.fiveHourStatus).toBe('rejected')
  })

  it('does not downgrade a full snapshot to partial; ignores overage types', () => {
    const full = fromUsageResponse({ rate_limits_available: true, rate_limits: { five_hour: { utilization: 5, resets_at: null } } }, NOW)
    expect(mergeRateLimitEvent(full, { rateLimitType: 'five_hour', utilization: 9 }, NOW + 1).partial).toBe(false)
    expect(mergeRateLimitEvent(full, { rateLimitType: 'overage', utilization: 9 }, NOW + 1)).toBe(full)
  })

  it('per-model events replace their row', () => {
    const a = mergeRateLimitEvent(EMPTY_LIMITS, { rateLimitType: 'seven_day_opus', utilization: 10 }, NOW)
    const b = mergeRateLimitEvent(a, { rateLimitType: 'seven_day_opus', utilization: 20 }, NOW)
    expect(b.models).toHaveLength(1)
    expect(b.models[0]).toMatchObject({ label: 'Opus', pct: 20 })
  })
})

describe('sanitizeSnapshot', () => {
  it('round-trips a snapshot and rejects junk', () => {
    const s = fromUsageResponse({ subscription_type: 'pro', rate_limits_available: true, rate_limits: { five_hour: { utilization: 1, resets_at: null } } }, NOW)
    expect(sanitizeSnapshot(JSON.parse(JSON.stringify(s)))).toEqual(s)
    expect(sanitizeSnapshot('x')).toBe(EMPTY_LIMITS)
    expect(sanitizeSnapshot({ fiveHour: { pct: 'a', resetsAt: 'b' }, asOf: 'z' }).fiveHour).toEqual({ pct: null, resetsAt: null })
  })
})

describe('thresholds and expiry', () => {
  it('levels at 75 and 90', () => {
    expect(limitLevel(null)).toBe('ok')
    expect(limitLevel(74.9)).toBe('ok')
    expect(limitLevel(75)).toBe('high')
    expect(limitLevel(89)).toBe('high')
    expect(limitLevel(90)).toBe('critical')
  })
  it('an elapsed window reads 0%', () => {
    expect(expireWindow({ pct: 80, resetsAt: NOW - 1 }, NOW)).toEqual({ pct: 0, resetsAt: null })
    expect(expireWindow({ pct: 80, resetsAt: NOW + 1 }, NOW)?.pct).toBe(80)
    expect(expireWindow(null, NOW)).toBeNull()
  })
  it('rejected stays until the reset passes', () => {
    const s = { ...EMPTY_LIMITS, fiveHourStatus: 'rejected' as const, fiveHour: { pct: 100, resetsAt: NOW + 60_000 } }
    expect(rejectedWindow(s, NOW)?.kind).toBe('five')
    expect(rejectedWindow(s, NOW + 60_001)).toBeNull()
  })
  it('throttle: one call per 60 s', () => {
    expect(shouldRefresh(null, NOW)).toBe(true)
    expect(shouldRefresh(NOW - 59_999, NOW)).toBe(false)
    expect(shouldRefresh(NOW - 60_000, NOW)).toBe(true)
  })
})

describe('formatters', () => {
  it('countdown', () => {
    expect(formatCountdown(null, NOW)).toBeNull()
    expect(formatCountdown(NOW - 1, NOW)).toBe('now')
    expect(formatCountdown(NOW + 10_000, NOW)).toBe('1m')
    expect(formatCountdown(NOW + 72 * 60_000, NOW)).toBe('1h 12m')
    expect(formatCountdown(NOW + 120 * 60_000, NOW)).toBe('2h')
    expect(formatCountdown(NOW + (3 * 24 + 5) * 3_600_000, NOW)).toBe('3d 5h')
  })
  it('clock text across midnight and the week', () => {
    expect(formatResetClock(new Date(2026, 10, 24, 22, 10).getTime(), NOW)).toBe('22:10')
    expect(formatResetClock(new Date(2026, 10, 25, 0, 5).getTime(), NOW)).toBe('tomorrow 00:05')
    expect(formatResetClock(new Date(2026, 10, 27, 9, 0).getTime(), NOW)).toBe('Fri 09:00')
    expect(formatResetClock(new Date(2026, 11, 8, 9, 0).getTime(), NOW)).toBe('Tue 8/12 09:00')
    expect(formatResetClock(null, NOW)).toBeNull()
  })
  it('countdown over a DST change uses elapsed time, not wall clock', () => {
    // 2026-10-25 EU clocks go back; elapsed 5 h is still "5h" whatever the zone.
    const t = Date.UTC(2026, 9, 25, 0, 0, 0)
    expect(formatCountdown(t + 5 * 3_600_000, t)).toBe('5h')
  })
  it('short text and as-of', () => {
    expect(formatResetShort(new Date(2026, 10, 27, 9, 0).getTime(), NOW, 'week')).toBe('Fri')
    expect(formatResetShort(new Date(2026, 10, 24, 20, 0).getTime(), NOW, 'week')).toBe('20:00')
    expect(formatResetShort(new Date(2026, 10, 24, 22, 10).getTime(), NOW, 'five')).toBe('22:10')
    expect(formatAsOf(new Date(2026, 10, 24, 13, 2).getTime(), NOW)).toBe('as of 13:02')
    expect(formatAsOf(null, NOW)).toBeNull()
  })
})
