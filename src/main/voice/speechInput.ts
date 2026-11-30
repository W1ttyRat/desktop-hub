// Speech input in main: which engine push-to-talk uses, transcription with Parakeet, and the wake word.
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { MIN_UTTERANCE_SAMPLES, WAKE_KEYWORDS, type SpeechEngine } from '@shared/speech'
import type { VoiceCharacter } from '@shared/voice'
import type { RecognizerClient } from './recognizer'

type Client = Pick<RecognizerClient, 'call' | 'feed' | 'stop' | 'onWake' | 'onCrash'>

export interface SpeechInputDeps {
  /** Parakeet and the wake model: where they are and whether they are installed. */
  asr: { dir: string; ready(): boolean }
  kws: { dir: string; ready(): boolean }
  asrClient: Client
  wakeClient: Client
  /** A writable folder for the generated keywords file. */
  dataDir: string
  onWake(): void
  /** The wake word stopped on its own. */
  onError(message: string): void
}

export class SpeechInput {
  /** Set after Parakeet failed once; Windows recognition is used until the app restarts. */
  private broken = false
  private wakeRequest = 0

  constructor(private d: SpeechInputDeps) {
    d.wakeClient.onWake = () => d.onWake()
    d.wakeClient.onCrash = (e) => d.onError(`The wake word stopped: ${e.message}`)
  }

  engine(): SpeechEngine {
    return !this.broken && this.d.asr.ready() ? 'parakeet' : 'windows'
  }

  private async asrCall<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (e) {
      this.broken = true
      this.d.asrClient.stop()
      throw new Error(`Parakeet failed (${e instanceof Error ? e.message : String(e)}). Windows recognition is used now; try again.`)
    }
  }

  /** Loads Parakeet ahead of the first sentence. */
  async warm(): Promise<void> {
    await this.asrCall(() => this.d.asrClient.call({ c: 'load', modelDir: this.d.asr.dir }))
  }

  /** The audio only passes through memory; it is never written anywhere. */
  async transcribe(samples: Float32Array): Promise<string> {
    if (samples.length < MIN_UTTERANCE_SAMPLES) return ''
    if (this.engine() !== 'parakeet') throw new Error('The speech model is not available.')
    return this.asrCall(() => this.d.asrClient.call({ c: 'transcribe', modelDir: this.d.asr.dir, samples }))
  }

  async startWake(character: VoiceCharacter): Promise<void> {
    if (!this.d.asr.ready() || !this.d.kws.ready()) throw new Error('The wake word needs the better speech recognition download.')
    const mine = ++this.wakeRequest
    const keywordsFile = join(this.d.dataDir, `wake-${character}.txt`)
    await writeFile(keywordsFile, WAKE_KEYWORDS[character].join('\n') + '\n', 'utf8')
    // Switched off or restarted while the file was being written.
    if (mine !== this.wakeRequest) return
    // A new process, so a change of character drops the old phrase.
    this.d.wakeClient.stop()
    await this.d.wakeClient.call({ c: 'wake-start', modelDir: this.d.kws.dir, keywordsFile })
  }

  wakeAudio(samples: Float32Array): void {
    this.d.wakeClient.feed(samples)
  }

  stopWake(): void {
    this.wakeRequest++
    this.d.wakeClient.stop()
  }

  shutdown(): void {
    this.d.wakeClient.stop()
    this.d.asrClient.stop()
  }
}
