// Pure helpers for the neural voices: reply chunking, mouth shapes from audio, and model status.

/** The natural voices are a download made on request; until it is `ready`, Windows speech is used. */
export type VoiceModelStatus =
  | { state: 'missing' }
  | { state: 'downloading'; percent: number }
  | { state: 'installing' }
  | { state: 'ready' }
  | { state: 'error'; message: string }

export const VOICE_MODEL_MB = 350

const MIN_CHUNK = 40
const MAX_CHUNK = 220

/**
 * Splits text into chunks that are synthesized one at a time, so speech starts early.
 * Short sentences are joined and very long ones are cut at a comma or space.
 */
export function speechChunks(text: string): string[] {
  const parts: string[] = []
  for (let s of text.split(/(?<=[.!?…])\s+/)) {
    s = s.trim()
    while (s.length > MAX_CHUNK) {
      const head = s.slice(0, MAX_CHUNK)
      const comma = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '))
      const at = comma >= MIN_CHUNK ? comma + 1 : head.lastIndexOf(' ') > 0 ? head.lastIndexOf(' ') : MAX_CHUNK
      parts.push(s.slice(0, at).trim())
      s = s.slice(at).trim()
    }
    if (s) parts.push(s)
  }
  const out: string[] = []
  for (const p of parts) {
    const last = out[out.length - 1]
    // The first chunk stays as it is: the shorter it is, the sooner speech starts.
    if (out.length > 1 && last.length < MIN_CHUNK && last.length + p.length < MAX_CHUNK) out[out.length - 1] = `${last} ${p}`
    else out.push(p)
  }
  return out
}

export const MOUTH_STEP_MS = 80

/** SAPI viseme ids standing for closed, half open, open and wide open (see `SAPI_TO_MOUTH`). */
const LOUDNESS_VISEMES = [0, 12, 1, 2] as const

/** One viseme per `MOUTH_STEP_MS`, from how loud that slice is compared with the loud parts of the clip. */
export function mouthEnvelope(samples: ArrayLike<number>, sampleRate: number): number[] {
  const step = Math.max(1, Math.round((sampleRate * MOUTH_STEP_MS) / 1000))
  const rms: number[] = []
  for (let i = 0; i < samples.length; i += step) {
    const end = Math.min(samples.length, i + step)
    let sum = 0
    for (let j = i; j < end; j++) sum += samples[j] * samples[j]
    rms.push(Math.sqrt(sum / (end - i)))
  }
  const sorted = [...rms].sort((a, b) => a - b)
  const peak = sorted[Math.floor(sorted.length * 0.9)] ?? 0
  return rms.map((v) => {
    const level = peak > 0 ? v / peak : 0
    return LOUDNESS_VISEMES[level < 0.12 ? 0 : level < 0.4 ? 1 : level < 0.75 ? 2 : 3]
  })
}
