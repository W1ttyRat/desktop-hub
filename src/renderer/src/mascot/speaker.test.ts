import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LINE_BANK, PersonaRateLimiter, type PersonaEvent } from '@shared/mascot/persona'
import { SPOKEN_MS_PER_WORD } from '@shared/mascot/reveal'
import { BUBBLE_SHOW_MS, PersonaSpeaker, REPLY_LINGER_MS } from './speaker'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const make = (fetchFresh: (e: PersonaEvent) => Promise<string | null> = async () => null, fresh = false) => {
  const s = new PersonaSpeaker(fetchFresh, new PersonaRateLimiter(undefined, () => Date.now()), () => 0)
  s.configure({ enabled: true, fresh })
  return s
}

describe('PersonaSpeaker', () => {
  it('shows a bank line immediately and hides it later', () => {
    const s = make()
    s.say('poke')
    expect(s.getLine()).toEqual({ text: LINE_BANK.poke[0], source: 'bank' })
    vi.advanceTimersByTime(BUBBLE_SHOW_MS + 1)
    expect(s.getLine()).toBeNull()
  })

  it('does nothing when disabled and clears on disable', () => {
    const s = make()
    s.say('poke')
    s.configure({ enabled: false, fresh: false })
    expect(s.getLine()).toBeNull()
    vi.advanceTimersByTime(10_000)
    s.say('done')
    expect(s.getLine()).toBeNull()
  })

  it('rate limits chatter', () => {
    const s = make()
    s.say('poke')
    const first = s.getLine()
    vi.advanceTimersByTime(1000)
    s.say('petted')
    expect(s.getLine()).toBe(first)
  })

  it('shows the bank line at once, then a stocked fresh line on the next occurrence', async () => {
    const fetchFresh = vi.fn(async () => 'Fresh!')
    const s = make(fetchFresh, true)
    s.say('done')
    expect(s.getLine()?.source).toBe('bank') // instant, never waits for Claude
    await vi.advanceTimersByTimeAsync(10)
    expect(fetchFresh).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(BUBBLE_SHOW_MS + 10)
    s.say('done')
    expect(s.getLine()).toEqual({ text: 'Fresh!', source: 'fresh' })
  })

  it('drops a fresh line still on its way when the character changes', async () => {
    let arrive: (text: string) => void = () => {}
    const s = make(() => new Promise((resolve) => (arrive = resolve)), true)
    s.say('done')
    s.forgetStock()
    arrive('Old character line')
    await vi.advanceTimersByTimeAsync(BUBBLE_SHOW_MS + 10)
    s.say('done')
    expect(s.getLine()?.source).toBe('bank')
  })

  it('stays on the bank when the fresh call is slow, fails, or fresh is off', async () => {
    const slow = make(() => new Promise(() => {}), true)
    slow.say('done')
    vi.advanceTimersByTime(BUBBLE_SHOW_MS + 10)
    slow.say('done')
    expect(slow.getLine()?.source).toBe('bank')

    const failing = make(async () => null, true)
    failing.say('done')
    await vi.advanceTimersByTimeAsync(BUBBLE_SHOW_MS + 10)
    failing.say('done')
    expect(failing.getLine()?.source).toBe('bank')

    const fetchFresh = vi.fn(async () => 'x')
    const off = make(fetchFresh, false)
    off.say('done')
    expect(fetchFresh).not.toHaveBeenCalled()
  })
})

describe('spoken reply bubble', () => {
  it('stays until the voice ends, then lingers and hides', () => {
    const s = make()
    s.sayReply('hello there')
    vi.advanceTimersByTime(500)
    expect(s.getLine()).toMatchObject({ text: 'hello there', spoken: true })
    s.endReply()
    expect(s.getLine()?.done).toBe(true)
    vi.advanceTimersByTime(REPLY_LINGER_MS + 1)
    expect(s.getLine()).toBeNull()
  })

  it('hides by itself when no end event arrives', () => {
    const s = make()
    s.sayReply('hello there')
    vi.advanceTimersByTime(2 * SPOKEN_MS_PER_WORD + REPLY_LINGER_MS + 1)
    expect(s.getLine()).toBeNull()
  })
})
