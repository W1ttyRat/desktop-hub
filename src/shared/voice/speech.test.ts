// Tests the pure speech helpers: end of speech, audio checks and wake phrases.
import { describe, expect, it } from 'vitest'
import { Endpointer, MAX_UTTERANCE_SAMPLES, WAKE_KEYWORDS, characterWakePhrase, isAudioChunk, joinChunks, wakePhrase } from './speech'
import { VOICE_CHARACTERS } from './voice'

const tone = (level: number): Float32Array => new Float32Array(1600).fill(level)

const run = (end: Endpointer, level: number, chunks: number): string => {
  let state = ''
  for (let i = 0; i < chunks; i++) state = end.feed(tone(level))
  return state
}

describe('Endpointer', () => {
  it('ends a sentence after speech followed by quiet', () => {
    const end = new Endpointer()
    expect(run(end, 0.002, 5)).toBe('waiting')
    expect(run(end, 0.1, 10)).toBe('speech')
    expect(run(end, 0.002, 12)).toBe('speech')
    expect(run(end, 0.002, 1)).toBe('done')
  })

  it('gives up when nothing is said, ignoring a single click', () => {
    const end = new Endpointer()
    run(end, 0.002, 10)
    expect(run(end, 0.5, 1)).toBe('waiting')
    expect(run(end, 0.002, 48)).toBe('waiting')
    expect(run(end, 0.002, 1)).toBe('nothing')
  })

  it('stops a sentence that never pauses', () => {
    const end = new Endpointer()
    run(end, 0.002, 1)
    expect(run(end, 0.1, 199)).toBe('done')
  })

  it('hears speech that starts at once over a noisy room', () => {
    const end = new Endpointer()
    expect(run(end, 0.2, 5)).toBe('speech')
    expect(run(end, 0.04, 13)).toBe('done')
  })
})

describe('audio helpers', () => {
  it('joins chunks and cuts them at the limit', () => {
    expect([...joinChunks([new Float32Array([1, 2]), new Float32Array([3, 4])], 3)]).toEqual([1, 2, 3])
    expect(joinChunks([]).length).toBe(0)
  })

  it('accepts only bounded Float32 audio over IPC', () => {
    expect(isAudioChunk(new Float32Array(10))).toBe(true)
    expect(isAudioChunk(new Float32Array(0))).toBe(false)
    expect(isAudioChunk(new Float32Array(MAX_UTTERANCE_SAMPLES + 1))).toBe(false)
    expect(isAudioChunk([0, 1])).toBe(false)
  })

  it("uses a pack's phrase only for a pack, which may have none", () => {
    expect(characterWakePhrase('nyx')).toBe('Hey Nyx')
    expect(characterWakePhrase('pack:spark', 'Hey Spark')).toBe('Hey Spark')
    expect(characterWakePhrase('pack:spark')).toBeUndefined()
  })

  it('has a wake phrase and keywords for every character', () => {
    for (const c of VOICE_CHARACTERS) expect(WAKE_KEYWORDS[c].length).toBeGreaterThan(0)
    expect(wakePhrase('nyx')).toBe('Hey Nyx')
  })
})
