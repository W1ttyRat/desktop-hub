// The real models, with Windows speech reading the test sentences into WAV files. Set HUB_SPEECH_MODELS to a folder
// holding both unpacked models (the app's userData/voice-models works); skipped otherwise.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { SPEECH_SAMPLE_RATE, WAKE_KEYWORDS, wakePhrase } from '@shared/voice/speech'
import { VOICE_CHARACTERS } from '@shared/voice/voice'
import { VoiceHost } from './host'
import { loadSpotter, loadTranscriber } from './sherpaSpeech'
import { PARAKEET, WAKE_MODEL } from './voiceModel'

const root = process.env.HUB_SPEECH_MODELS ?? ''
const live = process.platform === 'win32' && root !== '' && existsSync(join(root, PARAKEET.name))
const dir = live ? mkdtempSync(join(tmpdir(), 'hub-sherpa-')) : ''
const host = new VoiceHost()
afterAll(() => {
  host.shutdown()
  if (dir) rmSync(dir, { recursive: true, force: true })
})

/** Windows speech writes 22 kHz, so the WAV is resampled to the microphone's 16 kHz. */
async function say(text: string): Promise<Float32Array> {
  const wav = join(dir, 'say.wav')
  await host.synthToWav(text, wav)
  const sherpa = createRequire(import.meta.url)('sherpa-onnx-node')
  const { samples, sampleRate } = sherpa.readWave(wav, false) as { samples: Float32Array; sampleRate: number }
  const out = new Float32Array(Math.floor((samples.length * SPEECH_SAMPLE_RATE) / sampleRate))
  for (let i = 0; i < out.length; i++) {
    const at = (i * sampleRate) / SPEECH_SAMPLE_RATE
    const a = Math.floor(at)
    out[i] = samples[a] + ((samples[a + 1] ?? samples[a]) - samples[a]) * (at - a)
  }
  return out
}

/** Feeds audio the way the microphone does, with a second of quiet on both sides. */
function spotted(spot: (c: Float32Array) => boolean, speech: Float32Array): boolean {
  const all = new Float32Array(speech.length + SPEECH_SAMPLE_RATE * 2)
  all.set(speech, SPEECH_SAMPLE_RATE)
  let found = false
  for (let i = 0; i < all.length; i += 1600) if (spot(all.slice(i, i + 1600))) found = true
  return found
}

describe.skipIf(!live)('sherpa-onnx speech models', () => {
  it('transcribes a spoken sentence', async () => {
    const transcribe = loadTranscriber(join(root, PARAKEET.name))
    const heard = transcribe(await say('Please list the files in this project')).toLowerCase()
    console.log('heard:', heard)
    expect(heard).toContain('list the files')
    expect(heard).toContain('project')
  }, 120_000)

  it.each(VOICE_CHARACTERS)('wakes on "Hey %s" and not on ordinary talk', async (character) => {
    const keywords = join(dir, `wake-${character}.txt`)
    writeFileSync(keywords, WAKE_KEYWORDS[character].join('\n') + '\n')
    const spot = loadSpotter(join(root, WAKE_MODEL.name), keywords)
    expect(spotted(spot, await say(wakePhrase(character)))).toBe(true)
    expect(spotted(spot, await say('Please list the files in this project and run the tests'))).toBe(false)
  }, 120_000)
})
