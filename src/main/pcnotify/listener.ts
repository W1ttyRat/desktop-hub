import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import {
  classifySource, NewNotificationDetector, parseListenerLine, type PcNotifySource, type PcNotifyStatus
} from '@shared/notifications/pcnotify'
import { LISTENER_SCRIPT } from './script'

export interface ListenerEvents {
  /** A new notification from this source appeared (content is never available here). */
  onNew: (source: PcNotifySource) => void
  onStatus: (s: PcNotifyStatus) => void
}

/** Owns the PowerShell child while PC notifications are switched on. */
export class PcNotifyListener {
  private child: ChildProcessWithoutNullStreams | null = null
  private detector = new NewNotificationDetector()

  constructor(private ev: ListenerEvents) {}

  get running(): boolean {
    return this.child !== null
  }

  start(): void {
    if (this.child) return
    this.detector.reset()
    this.ev.onStatus('starting')
    let child: ChildProcessWithoutNullStreams
    try {
      child = spawn(
        'powershell.exe',
        ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(LISTENER_SCRIPT, 'utf16le').toString('base64')],
        { windowsHide: true }
      )
    } catch {
      this.ev.onStatus('unavailable')
      return
    }
    this.child = child
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (this.child !== child) return
      const m = parseListenerLine(line)
      if (!m) return
      if (m.t === 'status') this.ev.onStatus(m.value === 'Allowed' ? 'listening' : 'denied')
      else if (m.t === 'error') this.ev.onStatus('unavailable')
      else for (const n of this.detector.push(m.items)) this.ev.onNew(classifySource(n.app))
    })
    child.on('error', () => this.gone(child, 'unavailable'))
    child.on('exit', () => this.gone(child, null))
  }

  private gone(child: ChildProcessWithoutNullStreams, status: PcNotifyStatus | null): void {
    if (this.child !== child) return
    this.child = null
    if (status) this.ev.onStatus(status)
  }

  stop(): void {
    const c = this.child
    this.child = null
    try {
      c?.kill()
    } catch {
      /* already gone */
    }
    this.ev.onStatus('off')
  }
}
