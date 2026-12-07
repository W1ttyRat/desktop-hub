import { beforeEach, describe, expect, it } from 'vitest'
import { T } from './director'
import { advance, c, d, ev, setup } from './directorHarness'

beforeEach(setup)

describe('event expressions', () => {
  it('is shy on a head pat and drops it when the hold ends', () => {
    d.headPat()
    expect(c.getInputs().expression).toBe('shy')
    advance(T.pettingHold * 3)
    expect(c.getInputs().expression).toBeNull()
  })

  it('gets annoyed only by repeated pokes', () => {
    for (let i = 1; i < T.annoyedPokes; i++) d.poke()
    expect(c.getInputs().expression).toBeNull()
    d.poke()
    expect(c.getInputs().expression).toBe('annoyed')
  })

  it('is proud of a finished turn, not of a failed one', () => {
    d.onSession(ev({ kind: 'result', isError: false } as Parameters<typeof ev>[0]))
    expect(c.getInputs().expression).toBe('proud')
    d.onSession(ev({ kind: 'result', isError: true } as Parameters<typeof ev>[0]))
    expect(c.getInputs().expression).toBeNull()
  })
})
