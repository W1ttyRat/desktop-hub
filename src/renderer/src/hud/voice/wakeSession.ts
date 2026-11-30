// What happens to microphone audio while the wake word is on: spot the phrase, then take down one sentence.
// No browser or Electron access here, so it can be tested with plain functions.
import { Endpointer, joinChunks, type MicLight } from '@shared/voice/speech'

export interface WakeDeps {
  /** Audio for the wake-word spotter. */
  spot(chunk: Float32Array): void
  /** True while the microphone must be ignored (push-to-talk, or the mascot speaking). */
  paused(): boolean
  light(light: MicLight): void
  /** A sentence ended; resolves once it has been turned into text and sent. */
  sentence(samples: Float32Array): Promise<void>
}

export class WakeSession {
  private heard: Float32Array[] | null = null
  private end = new Endpointer()
  private busy = false

  constructor(private d: WakeDeps) {}

  /** The wake phrase was heard. Returns false when it must be ignored. */
  wake(): boolean {
    if (this.heard || this.busy || this.d.paused()) return false
    this.heard = []
    this.end = new Endpointer()
    this.d.light('listening')
    return true
  }

  feed(chunk: Float32Array): void {
    if (this.busy) return
    if (this.d.paused()) {
      if (this.heard) this.reset()
      return
    }
    if (!this.heard) {
      this.d.spot(chunk)
      return
    }
    this.heard.push(chunk)
    const state = this.end.feed(chunk)
    if (state === 'nothing') this.reset()
    else if (state === 'done') {
      const samples = joinChunks(this.heard)
      this.reset()
      this.busy = true
      void this.d.sentence(samples).finally(() => (this.busy = false))
    }
  }

  private reset(): void {
    this.heard = null
    this.d.light('wake')
  }
}
