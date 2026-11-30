import { spawn as nodeSpawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { VOICE_PROFILES, parseHostLine, ssmlFor, type HostCommand, type HostEvent, type VoiceCharacter } from '@shared/voice/voice'
import { encodedHostScript } from './hostScript'

type Spawn = (cmd: string, args: string[]) => ChildProcessWithoutNullStreams

const defaultSpawn: Spawn = (cmd, args) =>
  nodeSpawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }) as ChildProcessWithoutNullStreams

interface Waiter {
  match: (e: HostEvent) => boolean
  resolve: (e: HostEvent) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

/**
 * One long-lived PowerShell child, started on first use and restarted if it dies.
 * All voice features go through it; nothing else in the app talks to System.Speech.
 */
export class VoiceHost {
  private child: ChildProcessWithoutNullStreams | null = null
  private ready: Promise<boolean> | null = null
  private waiters = new Set<Waiter>()
  private listening = false
  /** Receives every event the host prints (the IPC layer forwards visemes etc. from here). */
  onEvent: (e: HostEvent) => void = () => {}

  constructor(private spawn: Spawn = defaultSpawn) {}

  /** Starts the child if needed. Resolves with whether the recognizer loaded. */
  start(): Promise<boolean> {
    if (this.ready) return this.ready
    this.ready = new Promise<boolean>((resolve, reject) => {
      let child: ChildProcessWithoutNullStreams
      try {
        child = this.spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encodedHostScript()])
      } catch (e) {
        this.ready = null
        reject(e instanceof Error ? e : new Error(String(e)))
        return
      }
      this.child = child
      const timer = setTimeout(() => fail(new Error('Voice host did not start in time')), 20_000)
      const fail = (err: Error): void => {
        clearTimeout(timer)
        this.dispose(err)
        reject(err)
      }
      createInterface({ input: child.stdout }).on('line', (line) => {
        const ev = parseHostLine(line)
        if (!ev) return
        if (ev.t === 'ready') {
          clearTimeout(timer)
          resolve(ev.recognizer)
        }
        this.dispatch(ev)
      })
      let stderr = ''
      child.stderr.on('data', (d: Buffer) => (stderr = (stderr + d.toString()).slice(-400)))
      child.on('error', (e) => fail(e))
      child.on('exit', () => fail(new Error(stderr.trim() || 'Voice host exited')))
    })
    // Swallow the unhandled rejection of a start nobody awaited; callers get the error via their own await.
    this.ready.catch(() => {})
    return this.ready
  }

  private dispatch(ev: HostEvent): void {
    if (ev.t === 'heard') this.listening = false
    for (const w of [...this.waiters]) {
      if (w.match(ev)) {
        this.waiters.delete(w)
        clearTimeout(w.timer)
        w.resolve(ev)
      }
    }
    this.onEvent(ev)
  }

  private dispose(err: Error): void {
    this.child?.removeAllListeners()
    try {
      this.child?.kill()
    } catch {
      /* already gone */
    }
    this.child = null
    this.ready = null
    this.listening = false
    for (const w of [...this.waiters]) {
      clearTimeout(w.timer)
      w.reject(err)
    }
    this.waiters.clear()
    this.onEvent({ t: 'error', message: err.message })
  }

  private send(cmd: HostCommand): void {
    if (!this.child) throw new Error('Voice host is not running')
    this.child.stdin.write(JSON.stringify(cmd) + '\n')
  }

  private wait(match: (e: HostEvent) => boolean, ms: number): Promise<HostEvent> {
    return new Promise((resolve, reject) => {
      const w: Waiter = {
        match,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters.delete(w)
          reject(new Error('Voice host timed out'))
        }, ms)
      }
      this.waiters.add(w)
    })
  }

  /** Opens the microphone. Rejects (with the host's message) when there is no recognizer or microphone. */
  async startListening(): Promise<void> {
    if (!(await this.start())) throw new Error('Speech recognition is not available on this PC.')
    if (this.listening) return
    const ok = this.wait((e) => e.t === 'listening' || e.t === 'error', 10_000)
    this.send({ c: 'listen-start' })
    const e = await ok
    if (e.t === 'error') throw new Error(e.message)
    this.listening = true
  }

  /** Stops the microphone and resolves with what was heard ('' = nothing). */
  async stopListening(): Promise<string> {
    if (!this.listening) return ''
    const done = this.wait((e) => e.t === 'heard' || e.t === 'error', 10_000)
    this.send({ c: 'listen-stop' })
    const e = await done
    this.listening = false
    if (e.t === 'error') throw new Error(e.message)
    return e.t === 'heard' ? e.text : ''
  }

  async speak(text: string, character?: VoiceCharacter): Promise<void> {
    await this.start()
    if (!character) {
      this.send({ c: 'speak', b64: Buffer.from(text, 'utf8').toString('base64') })
      return
    }
    const profile = VOICE_PROFILES[character]
    this.send({ c: 'speak', b64: Buffer.from(ssmlFor(text, profile), 'utf8').toString('base64'), ssml: true, voices: profile.voices })
  }

  /** Plays a WAV file; resolves once it has started. */
  async play(path: string): Promise<void> {
    await this.start()
    const done = this.wait((e) => e.t === 'play-start' || e.t === 'error', 10_000)
    this.send({ c: 'play', path })
    const e = await done
    if (e.t === 'error') throw new Error(e.message)
  }

  stopSpeaking(): void {
    if (this.child) this.send({ c: 'stop-speak' })
  }

  /** Test-only helpers (loopback: synthesize a WAV, then recognize it). */
  async synthToWav(text: string, path: string): Promise<void> {
    await this.start()
    const done = this.wait((e) => e.t === 'wav-done' || e.t === 'error', 30_000)
    this.send({ c: 'wav-synth', b64: Buffer.from(text, 'utf8').toString('base64'), path })
    const e = await done
    if (e.t === 'error') throw new Error(e.message)
  }

  async recognizeWav(path: string): Promise<string> {
    await this.start()
    const done = this.wait((e) => e.t === 'heard' || e.t === 'error', 30_000)
    this.send({ c: 'wav-listen', path })
    const e = await done
    if (e.t === 'error') throw new Error(e.message)
    return e.t === 'heard' ? e.text : ''
  }

  /** App quit: ask the child to leave, then kill it. */
  shutdown(): void {
    const child = this.child
    if (!child) return
    child.removeAllListeners()
    try {
      child.stdin.write(JSON.stringify({ c: 'quit' } satisfies HostCommand) + '\n')
      child.kill()
    } catch {
      /* already gone */
    }
    this.child = null
    this.ready = null
    this.listening = false
  }
}
