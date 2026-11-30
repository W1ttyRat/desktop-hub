import { ReactionGate } from '@shared/mascot/reactions'
import type { Task } from '@shared/notifications/tasks'

/** Alert glitch (phase 38c): which task changes deserve a ~250 ms colour split, and the rate limit. Pure + one gate. */

/** Task states that glitch the panel edge: a permission request and a failure. */
export function alertKey(t: Task): string | null {
  return t.state === 'waiting' || t.state === 'failed' ? `${t.id}|${t.since}|${t.state}` : null
}

/** Alert keys in `tasks` that were not in `seen`. */
export function newAlertKeys(seen: ReadonlySet<string>, tasks: readonly Task[]): string[] {
  const out: string[] = []
  for (const t of tasks) {
    const k = alertKey(t)
    if (k && !seen.has(k)) out.push(k)
  }
  return out
}

export const ALERT_COOLDOWN_MS = 4000

export const makeAlertGate = (now?: () => number): ReactionGate =>
  new ReactionGate({ 'alert-glitch': { cooldown: ALERT_COOLDOWN_MS, priority: 'important' } }, now)
