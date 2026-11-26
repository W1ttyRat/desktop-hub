import { describe, expect, it } from 'vitest'
import { MOUTH_STEP_MS, mouthEnvelope, speechChunks } from './neuralSpeech'

describe('speechChunks', () => {
  it('keeps the first sentence alone and joins later short ones', () => {
    expect(speechChunks('Done. Yes. No. Maybe.')).toEqual(['Done.', 'Yes. No. Maybe.'])
  })

  it('cuts very long sentences without losing words', () => {
    const long = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ')
    const chunks = speechChunks(long)
    expect(chunks.every((c) => c.length <= 220)).toBe(true)
    expect(chunks.join(' ')).toBe(long)
  })

  it('returns nothing for empty text', () => {
    expect(speechChunks('   ')).toEqual([])
  })
})

describe('mouthEnvelope', () => {
  it('closes the mouth on silence and opens it on loud audio, one step per slice', () => {
    const rate = 1000
    const quiet = new Array<number>(MOUTH_STEP_MS).fill(0)
    const loud = new Array<number>(MOUTH_STEP_MS).fill(0.5)
    expect(mouthEnvelope([...quiet, ...loud, ...quiet], rate)).toEqual([0, 2, 0])
  })

  it('stays closed for an all-silent clip', () => {
    expect(mouthEnvelope(new Array<number>(160).fill(0), 1000)).toEqual([0, 0])
  })
})
