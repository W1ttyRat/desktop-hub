import { SPOKEN_MS_PER_WORD, splitWords } from '@shared/mascot/reveal'
import {
  PersonaRateLimiter,
  pickBankLine,
  type PersonaEvent,
  type PersonaLine
} from '@shared/mascot/persona'

export const BUBBLE_SHOW_MS = 6000
export const REPLY_LINGER_MS = 3000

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
 * the bank line always works. With fresh lines on, each shown line also triggers a background fetch for that event; once it has arrived it is used the next time that event fires.
 */
export class PersonaSpeaker {
  settings: PersonaSettings = { ...defaultPersonaSettings }
  private line: PersonaLine | null = null
  private listeners = new Set<Listener>()
  private hideTimer: ReturnType<typeof setTimeout> | null = null
  private seq = 0
  private lastBank: string | undefined
  /** Phase 72: the current bond level; it unlocks extra lines. */
  bondLevel: () => number = () => 0
  /** Fresh lines fetched ahead of time, one per event: a Claude call takes seconds, a bubble must be instant. */
  private stock = new Map<PersonaEvent, string>()
  /** Bumped when the stock is dropped, so a fetch still on its way is ignored. */
  private generation = 0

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
    const stocked = this.settings.fresh ? this.stock.get(event) : undefined
    if (stocked) {
      this.stock.delete(event)
      this.show(id, { text: stocked, source: 'fresh' })
    } else {
      this.show(id, { text: pickBankLine(event, this.rand, this.lastBank, this.bondLevel()), source: 'bank' })
    }
    if (this.settings.fresh) this.refill(event)
  }

  /** A spoken reply goes in the bubble while the voice talks (no timer; `endReply` hides it a moment after speech ends). */
  sayReply(text: string): void {
    if (!this.settings.enabled) return
    this.set({ text, source: 'fresh', spoken: true })
    // Fallback if no end event ever comes (no voice engine, speech cut off): the estimated speaking time plus the linger.
    this.hideTimer = setTimeout(() => this.set(null), splitWords(text).length * SPOKEN_MS_PER_WORD + REPLY_LINGER_MS)
  }

  endReply(): void {
    if (!this.line?.spoken || this.line.done) return
    this.set({ ...this.line, done: true })
    this.hideTimer = setTimeout(() => this.set(null), REPLY_LINGER_MS)
  }

  /** Ask for the next fresh line for that event in the background (rate limited); it is shown on a later occurrence. */
  private refill(event: PersonaEvent): void {
    if (this.stock.has(event) || !this.limiter.allowFresh()) return
    const mine = this.generation
    this.fetchFresh(event).then(
      (text) => {
        if (text && mine === this.generation) this.stock.set(event, text)
      },
      () => undefined
    )
  }

  /** Lines fetched ahead of time belong to the character that was chosen then. */
  forgetStock(): void {
    this.generation++
    this.stock.clear()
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
