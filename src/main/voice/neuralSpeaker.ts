// Speaks a reply with a neural voice: synthesizes it chunk by chunk, plays the clips and times the mouth to them.
import { join } from 'node:path'
import { MOUTH_STEP_MS, speechChunks } from '@shared/voice/neuralSpeech'
import type { VoiceEvent } from '@shared/voice/voice'

export interface Clip {
  path: string
  ms: number
  mouth: number[]
}

export interface SpeakerDeps<V = { sid: number; speed: number }> {
  synth(text: string, voice: V, wavPath: string): Promise<{ ms: number; mouth: number[] }>
  /** Resolves once the clip has started playing. */
  play(wavPath: string): Promise<void>
  stopPlayback(): void
  remove(wavPath: string): void
  emit(e: VoiceEvent): void
  tmpDir: string
}

/** `V` is whatever picks the voice for the synthesizer: a Kokoro speaker, or a cloud voice id. */
export class NeuralSpeaker<V = { sid: number; speed: number }> {
  /** Bumped by every speak and stop; work belonging to an older number is dropped. */
  private run = 0
  private speaking = false
  private wake: (() => void) | null = null
  private clips = 0

  constructor(private deps: SpeakerDeps<V>) {}

  /**
   * Resolves once the first clip is playing (or the run was cancelled); the rest continues on its own.
   * Rejects only when nothing was heard, so the caller can fall back to another voice.
   */
  async speak(text: string, voice: V): Promise<void> {
    this.stop()
    const run = this.run
    const chunks = speechChunks(text)
    if (!chunks.length) return
    const first = await this.render(chunks[0], voice)
    if (run !== this.run) return this.deps.remove(first.path)
    try {
      await this.deps.play(first.path)
    } catch (e) {
      this.deps.remove(first.path)
      throw e
    }
    if (run !== this.run) return this.deps.stopPlayback()
    this.speaking = true
    this.deps.emit({ kind: 'speak-start' })
    void this.continue(run, first, chunks.slice(1), voice)
  }

  private async continue(run: number, clip: Clip, rest: string[], voice: V): Promise<void> {
    try {
      for (let i = 0; ; i++) {
        // Prepare the next clip while this one plays.
        const next = i < rest.length ? this.render(rest[i], voice) : null
        next?.catch(() => {})
        await this.follow(run, clip)
        this.deps.remove(clip.path)
        if (run !== this.run) void next?.then((c) => this.deps.remove(c.path), () => {})
        if (run !== this.run || !next) break
        clip = await next
        if (run !== this.run) return this.deps.remove(clip.path)
        await this.deps.play(clip.path)
        if (run !== this.run) return this.deps.stopPlayback()
      }
    } catch {
      /* a later chunk failed: end the speech where it is */
    }
    if (run === this.run) this.end()
  }

  /** Emits the mouth shapes while a clip plays; returns when it is over or the run is cancelled. */
  private async follow(run: number, clip: Clip): Promise<void> {
    const started = Date.now()
    let shown = -1
    while (run === this.run) {
      const at = Date.now() - started
      if (at >= clip.ms) return
      const id = clip.mouth[Math.floor(at / MOUTH_STEP_MS)] ?? 0
      if (id !== shown) this.deps.emit({ kind: 'viseme', id, ms: MOUTH_STEP_MS })
      shown = id
      // Step along the clock, so late timers do not add up.
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, Math.min(clip.ms - at, MOUTH_STEP_MS - (at % MOUTH_STEP_MS)))
        this.wake = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    }
  }

  private async render(text: string, voice: V): Promise<Clip> {
    const path = join(this.deps.tmpDir, `hub-speech-${process.pid}-${++this.clips}.wav`)
    return { path, ...(await this.deps.synth(text, voice, path)) }
  }

  private end(): void {
    if (!this.speaking) return
    this.speaking = false
    this.deps.emit({ kind: 'speak-end' })
  }

  /** Cancels pending work and cuts the audio. */
  stop(): void {
    this.run++
    this.wake?.()
    this.wake = null
    if (!this.speaking) return
    this.deps.stopPlayback()
    this.end()
  }
}
