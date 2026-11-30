// Utility process that runs one speech-input model. Decoding blocks (and a native crash is possible), so it stays out
// of main. Main starts one for transcription and a separate one for the wake word, so neither stalls the other.
import { loadSpotter, loadTranscriber } from './sherpaSpeech'

export type RecognizerRequest =
  | { c: 'load'; id: number; modelDir: string }
  | { c: 'transcribe'; id: number; modelDir: string; samples: Float32Array }
  | { c: 'wake-start'; id: number; modelDir: string; keywordsFile: string }
  /** One-way: no reply unless the wake phrase is heard. */
  | { c: 'wake-audio'; samples: Float32Array }
export type RecognizerReply = { id: number; ok: true; text: string } | { id: number; ok: false; error: string } | { wake: true }

let transcriber: ReturnType<typeof loadTranscriber> | null = null
let spotter: ReturnType<typeof loadSpotter> | null = null

const post = (reply: RecognizerReply): void => process.parentPort.postMessage(reply)

process.parentPort.on('message', ({ data }: { data: RecognizerRequest }) => {
  if (data.c === 'wake-audio') {
    if (spotter?.(data.samples)) post({ wake: true })
    return
  }
  try {
    let text = ''
    if (data.c === 'wake-start') spotter = loadSpotter(data.modelDir, data.keywordsFile)
    else {
      transcriber ??= loadTranscriber(data.modelDir)
      if (data.c === 'transcribe') text = transcriber(data.samples)
    }
    post({ id: data.id, ok: true, text })
  } catch (e) {
    post({ id: data.id, ok: false, error: e instanceof Error ? e.message : String(e) })
  }
})
