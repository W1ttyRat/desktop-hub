// Main-process side of one speech-input utility process: started on first use, optionally stopped when idle.
/// <reference types="electron-vite/node" />
import { utilityProcess, type UtilityProcess } from 'electron'
import workerPath from './recognizerWorker?modulePath'
import type { RecognizerReply, RecognizerRequest } from './recognizerWorker'

/** The first load reads about 650 MB from disk. */
const TIMEOUT_MS = 90_000

/** A request that gets a reply, without its id (`Omit` applied to each member). */
type Call = RecognizerRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never

interface Pending {
  resolve: (text: string) => void
  reject: (e: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export class RecognizerClient {
  private child: UtilityProcess | null = null
  private pending = new Map<number, Pending>()
  private nextId = 1
  private idle: ReturnType<typeof setTimeout> | null = null
  onWake: () => void = () => {}
  /** The process ended without being asked to. */
  onCrash: (reason: Error) => void = () => {}

  /** `idleMs` 0 = stays until `stop()`. */
  constructor(
    private name: string,
    private idleMs: number
  ) {}

  call(request: Call): Promise<string> {
    const child = this.start()
    if (this.idle) clearTimeout(this.idle)
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop(new Error('Speech recognition timed out')), TIMEOUT_MS)
      this.pending.set(id, { resolve, reject, timer })
      child.postMessage({ ...request, id } satisfies RecognizerRequest)
    })
  }

  /** Microphone audio for the wake word; dropped when the process is not running. */
  feed(samples: Float32Array): void {
    this.child?.postMessage({ c: 'wake-audio', samples } satisfies RecognizerRequest)
  }

  private start(): UtilityProcess {
    if (this.child) return this.child
    const child = utilityProcess.fork(workerPath, [], { serviceName: this.name })
    child.on('message', (reply: RecognizerReply) => {
      if ('wake' in reply) {
        this.onWake()
        return
      }
      const p = this.pending.get(reply.id)
      if (!p) return
      this.pending.delete(reply.id)
      clearTimeout(p.timer)
      if (reply.ok) p.resolve(reply.text)
      else p.reject(new Error(reply.error))
      if (this.idleMs && this.pending.size === 0) this.idle = setTimeout(() => this.stop(), this.idleMs)
    })
    child.on('exit', (code) => {
      if (this.child !== child) return
      const reason = new Error(`Speech recognition stopped (code ${code})`)
      this.stop(reason)
      this.onCrash(reason)
    })
    this.child = child
    return child
  }

  stop(reason: Error = new Error('Speech recognition stopped')): void {
    if (this.idle) clearTimeout(this.idle)
    this.idle = null
    const child = this.child
    this.child = null
    child?.kill()
    for (const p of this.pending.values()) {
      clearTimeout(p.timer)
      p.reject(reason)
    }
    this.pending.clear()
  }
}
