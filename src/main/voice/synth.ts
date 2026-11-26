// Main-process side of the synthesis utility process: started on first use, stopped when idle to free its memory.
/// <reference types="electron-vite/node" />
import { utilityProcess, type UtilityProcess } from 'electron'
import workerPath from './synthWorker?modulePath'
import type { SynthReply, SynthRequest } from './synthWorker'

const IDLE_MS = 5 * 60_000
const TIMEOUT_MS = 60_000

interface Pending {
  resolve: (r: { ms: number; mouth: number[] }) => void
  reject: (e: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export class SynthClient {
  private child: UtilityProcess | null = null
  private pending = new Map<number, Pending>()
  private nextId = 1
  private idle: ReturnType<typeof setTimeout> | null = null

  synth(request: Omit<SynthRequest, 'id'>): Promise<{ ms: number; mouth: number[] }> {
    const child = this.start()
    if (this.idle) clearTimeout(this.idle)
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop(new Error('Voice synthesis timed out')), TIMEOUT_MS)
      this.pending.set(id, { resolve, reject, timer })
      child.postMessage({ ...request, id } satisfies SynthRequest)
    })
  }

  private start(): UtilityProcess {
    if (this.child) return this.child
    const child = utilityProcess.fork(workerPath, [], { serviceName: 'Voice synthesis' })
    child.on('message', (reply: SynthReply) => {
      const p = this.pending.get(reply.id)
      if (!p) return
      this.pending.delete(reply.id)
      clearTimeout(p.timer)
      if (reply.ok) p.resolve(reply)
      else p.reject(new Error(reply.error))
      if (this.pending.size === 0) this.idle = setTimeout(() => this.stop(), IDLE_MS)
    })
    child.on('exit', (code) => {
      if (this.child === child) this.stop(new Error(`Voice synthesis stopped (code ${code})`))
    })
    this.child = child
    return child
  }

  stop(reason: Error = new Error('Voice synthesis stopped')): void {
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
