import {
  PersonaRateLimiter,
  pickBankLine,
  type PersonaEvent,
  type PersonaLine
} from '@shared/persona'

/** How long a fresh line may take before the bank line is shown instead. */
export const FRESH_WAIT_MS = 2500
export const BUBBLE_SHOW_MS = 6000

export interface PersonaSettings {
  /** Show bubbles at all. */
  enabled: boolean
  /** Also ask Claude for fresh lines (costs a little; off by default). */
  fresh: boolean
}

export const defaultPersonaSettings: PersonaSettings = { enabled: true, fresh: false }

type Listener = () => void

/**
 * Owns the current bubble line. The director calls `say(event)`; the limiter keeps it from chattering;
 * the bank line always works, a fresh line replaces it only when it arrives within `FRESH_WAIT_MS`.
 */
export class PersonaSpeaker {
  settings: PersonaSettings = { ...defaultPersonaSettings }
  private line: PersonaLine | null = null
  private listeners = new Set<Listener>()
  private hideTimer: ReturnType<typeof setTimeout> | null = null
  private seq = 0
  private lastBank: string | undefined

  constructor(
    private fetchFresh: (e: PersonaEvent) => Promise<string | null>,
    private limiter: PersonaRateLimiter = new PersonaRateLimiter(),
    private rand: () => number = Math.random
  ) {}

  getLine = (): PersonaLine | null => this.line

  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }

  configure(s: PersonaSettings): void {
    this.settings = s
    if (!s.enabled) this.clear()
  }

  say = (event: PersonaEvent): void => {
    if (!this.settings.enabled) return
    if (!this.limiter.allowBubble(event)) return
    const id = ++this.seq
    const bank = pickBankLine(event, this.rand, this.lastBank)
    if (!(this.settings.fresh && this.limiter.allowFresh())) {
      this.show(id, { text: bank, source: 'bank' })
      return
    }
    let settled = false
    const finish = (line: PersonaLine): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      this.show(id, line)
    }
    const timer = setTimeout(() => finish({ text: bank, source: 'bank' }), FRESH_WAIT_MS)
    this.fetchFresh(event).then(
      (text) => finish(text ? { text, source: 'fresh' } : { text: bank, source: 'bank' }),
      () => finish({ text: bank, source: 'bank' })
    )
  }

  clear(): void {
    this.seq++
    this.set(null)
  }

  private show(id: number, line: PersonaLine): void {
    if (id !== this.seq || !this.settings.enabled) return // superseded by a newer event, or switched off meanwhile
    if (line.source === 'bank') this.lastBank = line.text
    this.set(line)
    this.hideTimer = setTimeout(() => this.set(null), BUBBLE_SHOW_MS)
  }

  private set(line: PersonaLine | null): void {
    if (this.hideTimer) clearTimeout(this.hideTimer)
    this.hideTimer = null
    this.line = line
    for (const l of this.listeners) l()
  }
}
