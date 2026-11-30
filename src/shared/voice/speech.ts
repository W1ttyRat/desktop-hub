// Speech input (phase 71): audio limits, the wake phrases, and the end-of-sentence detector used after a wake word.
import { isVoiceCharacter, type VoiceCharacter } from './voice'

export const SPEECH_SAMPLE_RATE = 16_000
/** Longest single utterance, push-to-talk or after a wake word. */
export const MAX_UTTERANCE_SECONDS = 60
export const MAX_UTTERANCE_SAMPLES = SPEECH_SAMPLE_RATE * MAX_UTTERANCE_SECONDS
/** Anything shorter is a stray click, not speech. */
export const MIN_UTTERANCE_SAMPLES = SPEECH_SAMPLE_RATE * 0.3
export const SPEECH_MODEL_MB = 500

/** Which recognizer push-to-talk uses: the downloaded model, or Windows' own while it is missing or broken. */
export type SpeechEngine = 'parakeet' | 'windows'

/** The pet's light: off, waiting for the wake word, or taking down what you say. */
export type MicLight = 'off' | 'wake' | 'listening'
export const isMicLight = (v: unknown): v is MicLight => v === 'off' || v === 'wake' || v === 'listening'

export const isAudioChunk = (v: unknown): v is Float32Array => v instanceof Float32Array && v.length > 0 && v.length <= MAX_UTTERANCE_SAMPLES

/**
 * The wake model's keyword lines: "Hey <name>" cut into its BPE tokens (from the model's `bpe.model`).
 * A name can have several spellings, so that more pronunciations of it are caught.
 */
export const WAKE_KEYWORDS: Record<VoiceCharacter, readonly string[]> = {
  shard: ['▁HE Y ▁SHA R D'],
  volt: ['▁HE Y ▁ VO L T'],
  // Said "nicks": the written name alone rarely matches.
  nyx: ['▁HE Y ▁ N Y X', '▁HE Y ▁ N I X', '▁HE Y ▁ N IC K S']
}

export const wakePhrase = (character: VoiceCharacter): string => `Hey ${character[0].toUpperCase()}${character.slice(1)}`

/** The phrase that wakes `character`: the built-in one, else the pack's. Undefined when it has none. */
export const characterWakePhrase = (character: string, packPhrase?: string): string | undefined =>
  isVoiceCharacter(character) ? wakePhrase(character) : packPhrase

export function joinChunks(chunks: readonly Float32Array[], maxSamples = MAX_UTTERANCE_SAMPLES): Float32Array {
  const length = Math.min(maxSamples, chunks.reduce((n, c) => n + c.length, 0))
  const out = new Float32Array(length)
  let at = 0
  for (const c of chunks) {
    if (at >= length) break
    out.set(c.subarray(0, length - at), at)
    at += c.length
  }
  return out
}

export function rms(samples: ArrayLike<number>): number {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return samples.length ? Math.sqrt(sum / samples.length) : 0
}

export interface EndpointOptions {
  /** Give up when nothing is said for this long after the wake word. */
  startTimeoutMs: number
  /** This much quiet after speech ends the sentence. */
  silenceMs: number
  maxMs: number
  /** Quietest level that can count as speech. */
  minLevel: number
}
export const DEFAULT_ENDPOINT: EndpointOptions = { startTimeoutMs: 6000, silenceMs: 1300, maxMs: 20_000, minLevel: 0.012 }

/** `done` = a sentence ended (or hit the length limit); `nothing` = no speech came. */
export type EndpointState = 'waiting' | 'speech' | 'done' | 'nothing'

/** Finds the end of a sentence from loudness: speech is what stands well above the room's quietest level so far. */
export class Endpointer {
  private total = 0
  private quiet = 0
  private voiced = 0
  private floor = Infinity
  private state: EndpointState = 'waiting'

  constructor(private o: EndpointOptions = DEFAULT_ENDPOINT) {}

  feed(chunk: Float32Array, sampleRate = SPEECH_SAMPLE_RATE): EndpointState {
    if (this.state === 'done' || this.state === 'nothing') return this.state
    const ms = (chunk.length / sampleRate) * 1000
    const level = rms(chunk)
    this.total += ms
    this.floor = Math.min(this.floor, level)
    const loud = level > Math.max(this.o.minLevel, Math.min(this.floor, 0.03) * 3)
    if (loud) {
      this.voiced += ms
      this.quiet = 0
      // A single click is not a sentence.
      if (this.voiced >= 150) this.state = 'speech'
    } else {
      this.quiet += ms
      if (this.state === 'waiting') this.voiced = 0
    }
    if (this.state === 'speech') {
      if (this.quiet >= this.o.silenceMs || this.total >= this.o.maxMs) this.state = 'done'
    } else if (this.total >= this.o.startTimeoutMs) this.state = 'nothing'
    return this.state
  }
}
