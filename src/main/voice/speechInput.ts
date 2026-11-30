// Speech input in main: which engine push-to-talk uses, transcription with Parakeet, and the wake word.
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { MIN_UTTERANCE_SAMPLES, WAKE_KEYWORDS, type SpeechEngine } from '@shared/voice/speech'
import type { VoiceCharacter } from '@shared/voice/voice'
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
  private wakeOn = false

  constructor(private d: SpeechInputDeps) {
    d.wakeClient.onWake = () => d.onWake()
    d.wakeClient.onCrash = (e) => {
      this.wakeOn = false
      d.onError(`The wake word stopped: ${e.message}`)
    }
  }

  engine(): SpeechEngine {
    return !this.broken && this.d.asr.ready() ? 'parakeet' : 'windows'
  }

  private async asrCall<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e)
      this.fail(reason)
      throw new Error(`Parakeet failed (${reason}). Push-to-talk uses Windows recognition until the app restarts; try again.`)
    }
  }

  /** The wake word needs Parakeet for the sentence after the phrase, so it goes down with it. */
  private fail(reason: string): void {
    this.broken = true
    this.d.asrClient.stop()
    if (!this.wakeOn) return
    this.stopWake()
    this.d.onError(
      `The wake word stopped because speech recognition failed (${reason}). It stays off until the app restarts; push-to-talk uses Windows recognition.`
    )
  }

  private assertWakeAvailable(): void {
    if (this.broken) throw new Error('The wake word is off until the app restarts, because speech recognition failed.')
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

  /** `lookup` may be slow (a pack is read from disk); a newer start or a stop meanwhile drops this one. */
  async startWake(
    character: string,
    lookup: () => Promise<readonly string[]> = async () => WAKE_KEYWORDS[character as VoiceCharacter]
  ): Promise<void> {
    this.assertWakeAvailable()
    if (!this.d.asr.ready() || !this.d.kws.ready()) throw new Error('The wake word needs the better speech recognition download.')
    // Taken before the first await, so requests keep the order they arrived in.
    const mine = ++this.wakeRequest
    const keywords = await lookup()
    if (mine !== this.wakeRequest) return
    this.wakeOn = true
    const keywordsFile = join(this.d.dataDir, `wake-${character.replace(/[^a-z0-9-]/g, '-')}.txt`)
    await writeFile(keywordsFile, keywords.join('\n') + '\n', 'utf8')
    // Parakeet may have failed while the file was being written.
    this.assertWakeAvailable()
    // Switched off or restarted while the file was being written.
    if (mine !== this.wakeRequest) return
    // A new process, so a change of character drops the old phrase.
    this.d.wakeClient.stop()
    await this.d.wakeClient.call({ c: 'wake-start', modelDir: this.d.kws.dir, keywordsFile })
    this.assertWakeAvailable()
  }

  wakeAudio(samples: Float32Array): void {
    this.d.wakeClient.feed(samples)
  }

  stopWake(): void {
    this.wakeRequest++
    this.wakeOn = false
    this.d.wakeClient.stop()
  }

  shutdown(): void {
    this.d.wakeClient.stop()
    this.d.asrClient.stop()
  }
}
