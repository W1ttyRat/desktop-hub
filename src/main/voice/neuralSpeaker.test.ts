import { describe, expect, it } from 'vitest'
import type { VoiceEvent } from '@shared/voice/voice'
import { NeuralSpeaker, type SpeakerDeps } from './neuralSpeaker'

const voice = { sid: 1, speed: 1 }
const TEXT = 'This is the first sentence of the reply. And here is the second one.'

function setup(over: Partial<SpeakerDeps> = {}) {
  const events: VoiceEvent[] = []
  const played: string[] = []
  const removed: string[] = []
  let stops = 0
  const speaker = new NeuralSpeaker({
    synth: async () => ({ ms: 100, mouth: [2, 0] }),
    play: async (p) => void played.push(p),
    stopPlayback: () => void stops++,
    remove: (p) => void removed.push(p),
    emit: (e) => void events.push(e),
    tmpDir: 'tmp',
    ...over
  })
  return { speaker, events, played, removed, stops: () => stops }
}
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

describe('NeuralSpeaker', () => {
  it('plays every chunk with one start and one end, and removes the clips', async () => {
    const t = setup()
    await t.speaker.speak(TEXT, voice)
    await wait(400)
    expect(t.played).toHaveLength(2)
    expect(t.removed).toEqual(t.played)
    expect(t.events.filter((e) => e.kind === 'speak-start')).toHaveLength(1)
    expect(t.events.filter((e) => e.kind === 'speak-end')).toHaveLength(1)
    expect(t.events.at(-1)?.kind).toBe('speak-end')
    expect(t.events.some((e) => e.kind === 'viseme' && e.id === 2)).toBe(true)
  })

  it('stop cuts the audio and ends exactly once', async () => {
    const t = setup({ synth: async () => ({ ms: 5000, mouth: [2] }) })
    await t.speaker.speak(TEXT, voice)
    t.speaker.stop()
    await wait(50)
    expect(t.stops()).toBe(1)
    expect(t.played).toHaveLength(1)
    expect(t.events.filter((e) => e.kind === 'speak-end')).toHaveLength(1)
  })

  it('rejects without any event when the first chunk fails', async () => {
    const t = setup({ synth: async () => Promise.reject(new Error('no model')) })
    await expect(t.speaker.speak(TEXT, voice)).rejects.toThrow('no model')
    expect(t.events).toEqual([])
  })

  it('stays silent when stopped before the first clip is ready', async () => {
    const t = setup({
      synth: async () => {
        await wait(30)
        return { ms: 100, mouth: [2] }
      }
    })
    const done = t.speaker.speak(TEXT, voice)
    t.speaker.stop()
    await done
    expect(t.played).toEqual([])
    expect(t.events).toEqual([])
  })
})
