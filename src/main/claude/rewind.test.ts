// Tests for the rewind helpers: the cut point, the trimmed transcript and stale saved cuts.
import { describe, expect, it } from 'vitest'
import { cutPoint, dropStaleCut, upTo } from './rewind'

const chain = [{ uuid: 'u1' }, { uuid: 'a1' }, { uuid: 'u2' }, { uuid: 'a2' }]

describe('cutPoint', () => {
  it('is the entry before the message', () => expect(cutPoint(chain, 'u2')).toBe('a1'))
  it('is null for the first message', () => expect(cutPoint(chain, 'u1')).toBeNull())
  it('rejects an unknown message', () => expect(() => cutPoint(chain, 'x')).toThrow(/no longer/))
})

describe('upTo', () => {
  it('keeps entries through the cut', () => expect(upTo(chain, 'a1')).toEqual(chain.slice(0, 2)))
  it('keeps everything without a cut or with an unknown one', () => {
    expect(upTo(chain, undefined)).toBe(chain)
    expect(upTo(chain, 'x')).toBe(chain)
  })
})

describe('dropStaleCut', () => {
  const entry = { sessionId: 's', cwd: 'C:/proj', title: 't', lastUsed: 1, resumeAt: 'a1', resumeTail: 'a2' }
  it('keeps the cut while the transcript is unchanged or unreadable', () => {
    expect(dropStaleCut(entry, chain)).toBeNull()
    expect(dropStaleCut(entry, [])).toBeNull()
  })
  it('drops the cut once the transcript has a new last entry', () => {
    expect(dropStaleCut(entry, [...chain, { uuid: 'u3' }])).toEqual({ sessionId: 's', cwd: 'C:/proj', title: 't', lastUsed: 1 })
  })
})
