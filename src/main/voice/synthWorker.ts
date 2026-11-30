// Utility process that runs the Kokoro model. Synthesis blocks (and a native crash is possible), so it stays out of main.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { mouthEnvelope } from '@shared/voice/neuralSpeech'

export interface SynthRequest {
  id: number
  modelDir: string
  text: string
  sid: number
  speed: number
  wavPath: string
}
export type SynthReply = { id: number; ok: true; ms: number; mouth: number[] } | { id: number; ok: false; error: string }

interface Audio {
  samples: Float32Array
  sampleRate: number
}
interface Sherpa {
  OfflineTts: new (config: unknown) => { generate(r: { text: string; sid: number; speed: number; enableExternalBuffer: boolean }): Audio }
  writeWave(path: string, audio: Audio): void
}

const sherpa = (): Sherpa => createRequire(import.meta.url)('sherpa-onnx-node') as Sherpa
let tts: InstanceType<Sherpa['OfflineTts']> | null = null

function load(dir: string): InstanceType<Sherpa['OfflineTts']> {
  const file = (name: string): string => join(dir, name)
  return new (sherpa().OfflineTts)({
    model: {
      kokoro: {
        model: file('model.onnx'),
        voices: file('voices.bin'),
        tokens: file('tokens.txt'),
        dataDir: file('espeak-ng-data'),
        dictDir: file('dict'),
        lexicon: [file('lexicon-us-en.txt'), file('lexicon-zh.txt')].join(',')
      },
      // More threads did not help on the test PC.
      numThreads: 4,
      provider: 'cpu'
    },
    maxNumSentences: 1
  })
}

process.parentPort.on('message', ({ data }: { data: SynthRequest }) => {
  let reply: SynthReply
  try {
    tts ??= load(data.modelDir)
    // Electron does not allow external array buffers, hence the copy.
    const audio = tts.generate({ text: data.text, sid: data.sid, speed: data.speed, enableExternalBuffer: false })
    sherpa().writeWave(data.wavPath, audio)
    reply = {
      id: data.id,
      ok: true,
      ms: Math.round((audio.samples.length / audio.sampleRate) * 1000),
      mouth: mouthEnvelope(audio.samples, audio.sampleRate)
    }
  } catch (e) {
    reply = { id: data.id, ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  process.parentPort.postMessage(reply)
})
