import { describe, expect, it } from 'vitest'
import { cutPoint, upTo } from './rewind'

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
