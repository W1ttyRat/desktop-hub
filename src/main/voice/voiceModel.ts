// Downloads, verifies and unpacks a speech model into the user's data folder. Models are never in git or the installer.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { VoiceModelStatus } from '@shared/voice/neuralSpeech'
import { KWS_FILES } from './sherpaSpeech'

export interface ModelSpec {
  name: string
  url: string
  bytes: number
  sha256: string
  /** Files that must be there for the model to count as installed. */
  needed: readonly string[]
}

export const KOKORO: ModelSpec = {
  name: 'kokoro-multi-lang-v1_0',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2',
  bytes: 349_886_476,
  sha256: '60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4',
  needed: ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-us-en.txt', 'espeak-ng-data']
}

/** Speech to text (phase 71): Parakeet TDT 0.6b v2, English, int8. */
export const PARAKEET: ModelSpec = {
  name: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2',
  bytes: 482_440_461,
  sha256: '6fc4426b54aa549a0019b8a75b8dea59164e71790a37ac56a045ad57f915f714',
  needed: ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt']
}

/** The wake-word spotter (phase 71). */
export const WAKE_MODEL: ModelSpec = {
  name: 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2',
  bytes: 17_626_723,
  sha256: 'f170013b4716e41b62b9bfd809687c207cef798ef9bc6534d524e17af9b6561a',
  needed: KWS_FILES
}

/** Windows' own tar reads .tar.bz2; the full path keeps another `tar` on PATH out of it. */
const systemTar = (archive: string, into: string): Promise<unknown> =>
  promisify(execFile)(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', archive, '-C', into], { windowsHide: true })

export class VoiceModel {
  private busy: Exclude<VoiceModelStatus, { state: 'missing' | 'ready' }> | null = null
  private running = false

  constructor(
    private root: string,
    private onChange: (s: VoiceModelStatus) => void,
    private fetcher: (url: string) => Promise<Response>,
    private spec: ModelSpec = KOKORO,
    private extract: (archive: string, into: string) => Promise<unknown> = systemTar
  ) {}

  get dir(): string {
    return join(this.root, this.spec.name)
  }

  status(): VoiceModelStatus {
    if (this.busy) return this.busy
    return this.spec.needed.every((f) => existsSync(join(this.dir, f))) ? { state: 'ready' } : { state: 'missing' }
  }

  private set(s: VoiceModel['busy']): void {
    this.busy = s
    this.onChange(this.status())
  }

  /** Does nothing while a download runs or when the model is already there. Failures end in the `error` status. */
  async install(): Promise<void> {
    if (this.running || this.status().state === 'ready') return
    this.running = true
    const archive = join(this.root, `${this.spec.name}.part`)
    const staging = join(this.root, `${this.spec.name}.staging`)
    try {
      this.set({ state: 'downloading', percent: 0 })
      await mkdir(this.root, { recursive: true })
      await this.download(archive)
      this.set({ state: 'installing' })
      await rm(staging, { recursive: true, force: true })
      await mkdir(staging)
      await this.extract(archive, staging)
      await rm(this.dir, { recursive: true, force: true })
      await rename(join(staging, this.spec.name), this.dir)
      this.set(null)
    } catch (e) {
      this.set({ state: 'error', message: e instanceof Error ? e.message : String(e) })
    } finally {
      this.running = false
      await rm(archive, { force: true }).catch(() => {})
      await rm(staging, { recursive: true, force: true }).catch(() => {})
    }
  }

  private async download(to: string): Promise<void> {
    const res = await this.fetcher(this.spec.url)
    if (!res.ok || !res.body) throw new Error(`Download failed (HTTP ${res.status})`)
    const hash = createHash('sha256')
    const file = await open(to, 'w')
    try {
      let got = 0
      let percent = 0
      for await (const chunk of res.body) {
        got += chunk.byteLength
        if (got > this.spec.bytes) break
        hash.update(chunk)
        await file.write(chunk)
        const p = Math.floor((got / this.spec.bytes) * 100)
        if (p !== percent) this.set({ state: 'downloading', percent: (percent = p) })
      }
      if (got !== this.spec.bytes || hash.digest('hex') !== this.spec.sha256) throw new Error('The downloaded file does not match the expected one')
    } finally {
      await file.close()
    }
  }
}

type Part = Pick<VoiceModel, 'status' | 'install'>

/** One status for models downloaded together: whatever the first unfinished one reports. */
export function statusOfAll(parts: readonly Part[]): VoiceModelStatus {
  return parts.map((p) => p.status()).find((s) => s.state !== 'ready') ?? { state: 'ready' }
}

/** Installs them one after another; stops at the first that fails. */
export async function installAll(parts: readonly Part[]): Promise<void> {
  for (const p of parts) {
    await p.install()
    if (p.status().state !== 'ready') return
  }
}
