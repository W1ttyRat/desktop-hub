import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { parseDesktopLine, type RawWin } from '@shared/pet/desktop'
import type { MediaKind } from '@shared/pet/media'
import { encodedHostScript } from './hostScript'

export interface DesktopHostEvents {
  /** Fresh window list in physical pixels, top-most first; only sent when it changed. */
  onWins: (list: RawWin[]) => void
  onMedia: (kind: MediaKind) => void
}

/**
 * Owns the one PowerShell child of phase 34 (window rects + what media plays). Started on demand, stopped when
 * neither window rects (pet shown) nor media are wanted. Nothing is logged.
 */
export class DesktopHost {
  private child: ChildProcessWithoutNullStreams | null = null
  private hz = 0
  private media = false

  constructor(private ev: DesktopHostEvents) {}

  get running(): boolean {
    return this.child !== null
  }

  start(): void {
    if (this.child) return
    let child: ChildProcessWithoutNullStreams
    try {
      child = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encodedHostScript(process.pid)], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      })
    } catch {
      return
    }
    this.child = child
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (this.child !== child) return
      const e = parseDesktopLine(line)
      if (!e) return
      if (e.t === 'wins') this.ev.onWins(e.list)
      else if (e.t === 'media') this.ev.onMedia(e.kind)
    })
    child.stderr.on('data', () => {}) // progress noise only
    child.stdin.on('error', () => {})
    // Only an unexpected exit gets here with the child still current: nothing can report a stop any more.
    const gone = (): void => {
      if (this.child !== child) return
      this.child = null
      this.ev.onMedia('none')
    }
    child.on('error', gone)
    child.on('exit', gone)
    this.send({ c: 'hz', value: this.hz })
    this.send({ c: 'media', on: this.media })
  }

  private send(o: object): void {
    try {
      this.child?.stdin.write(JSON.stringify(o) + '\n')
    } catch {
      /* child is going away */
    }
  }

  /** Window poll rate; 0 pauses. Starts the child on the first non-zero rate or media request. */
  setRate(hz: number): void {
    if (hz === this.hz) return
    this.hz = hz
    if (hz > 0 || this.media) this.start()
    this.send({ c: 'hz', value: hz })
    this.maybeStop()
  }

  setMedia(on: boolean): void {
    if (on === this.media) return
    this.media = on
    if (on || this.hz > 0) this.start()
    this.send({ c: 'media', on })
    this.maybeStop()
  }

  /** Mischief (phase 72); each does nothing while the child is not running. */
  tug(dx: number, ms: number): void {
    this.send({ c: 'tug', dx: Math.round(dx), ms })
  }
  nudge(id: number, dx: number): void {
    this.send({ c: 'nudge', id, dx })
  }
  behind(pet: number, id: number): void {
    this.send({ c: 'behind', pet, id })
  }

  private maybeStop(): void {
    if (this.hz === 0 && !this.media) this.stop()
  }

  stop(): void {
    const c = this.child
    this.child = null
    if (!c) return
    try {
      c.stdin.write('{"c":"quit"}\n')
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      try {
        c.kill()
      } catch {
        /* already gone */
      }
    }, 500)
  }
}
