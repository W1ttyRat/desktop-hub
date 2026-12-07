/**
 * Phase 27: what the mascot notices (page, git, todos, session status: names and counts only, nothing typed or
 * shown is kept), how it reacts (walk to a panel, pose, line), and when it may ask a question. Pure and tested.
 */
import type { PersonaEvent } from './persona'
import type { Pose } from './pose'

export const CHATTINESS = ['quiet', 'normal', 'chatty'] as const
export type Chattiness = (typeof CHATTINESS)[number]
export const isChattiness = (v: unknown): v is Chattiness => typeof v === 'string' && (CHATTINESS as readonly string[]).includes(v)

/** Min gap (ms) between two questions. Quiet never asks. */
export const ASK_GAP: Record<Chattiness, number> = { quiet: Infinity, normal: 4 * 60_000, chatty: 90_000 }
/** Same question may not come back sooner than this (at "normal"). */
export const ASK_SAME_COOLDOWN = 10 * 60_000
/** An unanswered question goes away on its own after this. */
export const ASK_TIMEOUT = 20_000
/** Chance per finished idle behavior that the mascot adds a small remark. */
export const REMARK_CHANCE: Record<Chattiness, number> = { quiet: 0, normal: 0.07, chatty: 0.2 }

export type AskAction =
  | { id: 'start-session'; projectPath: string; text: string }
  | { id: 'show-panel'; projectPath: string; panel: string }
  | { id: 'dismiss' }

export interface AskButton {
  label: string
  action: AskAction
}

export interface AskQuestion {
  /** Throttle key: the same key is not asked twice in a row within the cooldown. */
  key: string
  text: string
  buttons: AskButton[]
}

export type WatchEvent =
  | { type: 'page'; page: 'home' | 'project' | 'session' | 'browser' }
  | { type: 'git'; projectPath: string; dirty: number }
  | { type: 'todo'; projectPath: string; text: string }
  | { type: 'session'; phase: 'started' | 'done' | 'error' }

export interface WatchReaction {
  /** Perch ids to try in order (the first one that exists is used). */
  targets?: string[]
  pose?: Pose
  line?: PersonaEvent
  ask?: AskQuestion
}

/** Dirty working trees below this are normal and get no remark. */
export const DIRTY_REMARK_AT = 5

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

export function reactTo(ev: WatchEvent): WatchReaction | null {
  switch (ev.type) {
    case 'page':
      if (ev.page === 'home') return { targets: ['report', 'routines', 'usage', 'scratch'], pose: 'think' }
      if (ev.page === 'project') return { targets: ['overview', 'sessions'], pose: 'think' }
      return { targets: ['tabs'], pose: 'stand' }
    case 'git':
      if (ev.dirty < DIRTY_REMARK_AT) return null
      return {
        targets: ['git'],
        pose: 'point',
        line: 'dirty',
        ask: {
          key: `git:${ev.projectPath}`,
          text: `${ev.dirty} uncommitted changes here. Want me to point you at the Git panel?`,
          buttons: [
            { label: 'Show me', action: { id: 'show-panel', projectPath: ev.projectPath, panel: 'git' } },
            { label: 'Later', action: { id: 'dismiss' } }
          ]
        }
      }
    case 'todo':
      return {
        targets: ['notes'],
        pose: 'wave',
        line: 'todo',
        ask: {
          key: `todo:${ev.projectPath}`,
          text: `Want me to start a session for "${clip(ev.text.trim(), 40)}"?`,
          buttons: [
            { label: 'Start session', action: { id: 'start-session', projectPath: ev.projectPath, text: ev.text } },
            { label: 'No thanks', action: { id: 'dismiss' } }
          ]
        }
      }
    case 'session':
      if (ev.phase === 'started') return { targets: ['tabs'], pose: 'think' }
      if (ev.phase === 'error') return { pose: 'surprised' }
      return { pose: 'wave' }
  }
}

/** Throttle for questions: one open at a time, a global gap by chattiness, a per-key cooldown, backoff after refusals. */
export class AskGate {
  level: Chattiness = 'normal'
  private open = false
  private lastAt = -Infinity
  private byKey = new Map<string, number>()
  private strikes = 0

  constructor(private now: () => number = Date.now) {}

  /** May `key` be asked now? Records it (and marks a question as open) when yes. */
  allow(key: string): boolean {
    const gap = ASK_GAP[this.level]
    if (!Number.isFinite(gap) || this.open) return false
    const t = this.now()
    if (t - this.lastAt < gap * (1 + Math.min(3, this.strikes))) return false
    if (t - (this.byKey.get(key) ?? -Infinity) < ASK_SAME_COOLDOWN) return false
    this.open = true
    this.lastAt = t
    this.byKey.set(key, t)
    return true
  }

  /** The open question ended. Refusals (button "no", timeout, close) slow the next one down; accepting resets that. */
  closed(accepted: boolean): void {
    this.open = false
    this.strikes = accepted ? 0 : this.strikes + 1
  }

  get isOpen(): boolean {
    return this.open
  }
}
