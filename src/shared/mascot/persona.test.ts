import { describe, expect, it } from 'vitest'
import { LINE_BANK, MAX_LINE_CHARS, PERSONA_EVENTS, PersonaRateLimiter, pickBankLine, sanitizeLine } from './persona'

describe('line bank', () => {
  it('has lines for every event, all short', () => {
    for (const e of PERSONA_EVENTS) {
      expect(LINE_BANK[e].length).toBeGreaterThan(0)
      for (const l of LINE_BANK[e]) expect(l.length).toBeLessThanOrEqual(MAX_LINE_CHARS)
    }
  })

  it('picks within range and avoids repeating the last line', () => {
    expect(LINE_BANK.poke).toContain(pickBankLine('poke', () => 0.999))
    const first = LINE_BANK.poke[0]
    for (const r of [0, 0.1, 0.5, 0.99]) expect(pickBankLine('poke', () => r, first)).not.toBe(first)
  })
})

describe('sanitizeLine', () => {
  it('strips quotes and newlines, truncates, rejects empty', () => {
    expect(sanitizeLine('"Hello there."\n')).toBe('Hello there.')
    expect(sanitizeLine('a\nb')).toBe('a b')
    expect(sanitizeLine('   ')).toBeNull()
    const long = sanitizeLine('x'.repeat(300))!
    expect(long.length).toBe(MAX_LINE_CHARS)
    expect(long.endsWith('…')).toBe(true)
  })
})

describe('PersonaRateLimiter', () => {
  const make = (): { r: PersonaRateLimiter; adv: (ms: number) => void } => {
    let t = 0
    return {
      r: new PersonaRateLimiter({ bubbleGapMs: 1000, freshGapMs: 5000, freshPerHour: 2 }, () => t),
      adv: (ms) => {
        t += ms
      }
    }
  }

  it('spaces bubbles, letting urgent events through sooner', () => {
    const { r, adv } = make()
    expect(r.allowBubble('poke')).toBe(true)
    adv(500)
    expect(r.allowBubble('poke')).toBe(false)
    adv(1500) // 2000 since the bubble
    expect(r.allowBubble('poke')).toBe(true)
    adv(1600)
    expect(r.allowBubble('error')).toBe(true) // urgent gap 1500 < 1600
  })

  it('urgent events still have a floor', () => {
    const { r, adv } = make()
    expect(r.allowBubble('error')).toBe(true)
    adv(100)
    expect(r.allowBubble('permission')).toBe(false)
  })

  it('spaces fresh lines and caps them per hour', () => {
    const { r, adv } = make()
    expect(r.allowFresh()).toBe(true)
    adv(1000)
    expect(r.allowFresh()).toBe(false)
    adv(5000)
    expect(r.allowFresh()).toBe(true)
    adv(10_000)
    expect(r.allowFresh()).toBe(false) // hourly cap of 2
    adv(3_600_000)
    expect(r.allowFresh()).toBe(true)
  })
})
