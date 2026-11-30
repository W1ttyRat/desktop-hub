// The two sherpa-onnx models behind speech input: Parakeet (speech to text) and the small wake-word spotter.
// No Electron here, so tests can run it against the real models. Loading and decoding block: use it from a worker.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { SPEECH_SAMPLE_RATE } from '@shared/voice/speech'

interface Waveform {
  samples: Float32Array
  sampleRate: number
}
interface Stream {
  acceptWaveform(w: Waveform): void
}
interface Sherpa {
  OfflineRecognizer: new (config: unknown) => {
    createStream(): Stream
    decode(s: Stream): void
    getResult(s: Stream): { text: string }
  }
  KeywordSpotter: new (config: unknown) => {
    createStream(): Stream
    isReady(s: Stream): boolean
    decode(s: Stream): void
    reset(s: Stream): void
    getResult(s: Stream): { keyword: string }
  }
}

const sherpa = (): Sherpa => createRequire(import.meta.url)('sherpa-onnx-node') as Sherpa
const featConfig = { sampleRate: SPEECH_SAMPLE_RATE, featureDim: 80 }

export function loadTranscriber(dir: string): (samples: Float32Array) => string {
  const file = (name: string): string => join(dir, name)
  const rec = new (sherpa().OfflineRecognizer)({
    featConfig,
    modelConfig: {
      transducer: { encoder: file('encoder.int8.onnx'), decoder: file('decoder.int8.onnx'), joiner: file('joiner.int8.onnx') },
      tokens: file('tokens.txt'),
      modelType: 'nemo_transducer',
      numThreads: 4,
      provider: 'cpu'
    }
  })
  return (samples) => {
    const stream = rec.createStream()
    stream.acceptWaveform({ samples, sampleRate: SPEECH_SAMPLE_RATE })
    rec.decode(stream)
    return rec.getResult(stream).text.trim()
  }
}

const KWS_SUFFIX = 'epoch-12-avg-2-chunk-16-left-64.onnx'
export const KWS_FILES = [`encoder-${KWS_SUFFIX}`, `decoder-${KWS_SUFFIX}`, `joiner-${KWS_SUFFIX}`, 'tokens.txt']

/**
 * Returns a function that takes microphone audio as it arrives and says whether the wake phrase was just heard.
 * `keywordsFile` holds one tokenized phrase per line. Nothing of the audio is kept beyond the model's own window.
 */
export function loadSpotter(dir: string, keywordsFile: string): (samples: Float32Array) => boolean {
  const [encoder, decoder, joiner, tokens] = KWS_FILES.map((f) => join(dir, f))
  const spotter = new (sherpa().KeywordSpotter)({
    featConfig,
    modelConfig: { transducer: { encoder, decoder, joiner }, tokens, numThreads: 1, provider: 'cpu' },
    keywordsFile,
    // A higher score and a lower threshold make the phrase easier to trigger.
    keywordsScore: 1.5,
    keywordsThreshold: 0.2
  })
  const stream = spotter.createStream()
  return (samples) => {
    stream.acceptWaveform({ samples, sampleRate: SPEECH_SAMPLE_RATE })
    let found = false
    while (spotter.isReady(stream)) {
      spotter.decode(stream)
      if (spotter.getResult(stream).keyword) {
        found = true
        spotter.reset(stream)
      }
    }
    return found
  }
}
