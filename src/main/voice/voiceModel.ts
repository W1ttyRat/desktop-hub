// Downloads, verifies and unpacks the Kokoro model into the user's data folder. It is never in git or the installer.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { VoiceModelStatus } from '@shared/neuralSpeech'

export interface ModelSpec {
  name: string
  url: string
  bytes: number
  sha256: string
}

export const KOKORO: ModelSpec = {
  name: 'kokoro-multi-lang-v1_0',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2',
  bytes: 349_886_476,
  sha256: '60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4'
}

const NEEDED = ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-us-en.txt', 'espeak-ng-data']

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
    return NEEDED.every((f) => existsSync(join(this.dir, f))) ? { state: 'ready' } : { state: 'missing' }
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
