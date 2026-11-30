import type { Report, ReportItem } from '@shared/notifications/report'
import type { DayStats } from '@shared/metrics/stats'
import { isListed, type Task } from '@shared/notifications/tasks'
import { fmtDay } from '../../charts/scale'

/** Pure text and numbers for the Home header band and the project cards (phase 38c). */

export function greeting(hour: number): string {
  if (hour < 5) return 'Still up'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "2 sessions are running. 1 is waiting for your permission." Empty parts are left out. */
export function statusSentence(tasks: readonly Task[]): string {
  const live = tasks.filter(isListed)
  const sessions = live.filter((t) => t.kind === 'session')
  const running = sessions.filter((t) => t.state === 'running').length
  const waiting = sessions.filter((t) => t.state === 'waiting').length
  const failed = live.filter((t) => t.state === 'failed').length
  const parts: string[] = []
  if (running) parts.push(running === 1 ? '1 session is running.' : `${running} sessions are running.`)
  if (waiting) {
    const lead = running ? (waiting === 1 ? '1 is' : `${waiting} are`) : waiting === 1 ? '1 session is' : `${waiting} sessions are`
    parts.push(`${lead} waiting for your permission.`)
  }
  if (failed) parts.push(failed === 1 ? '1 task failed.' : `${failed} tasks failed.`)
  return parts.length ? parts.join(' ') : 'All quiet. Nothing is running.'
}

/** Cost of the last day in the list (today is last). */
export function spentToday(days: readonly DayStats[]): number {
  return days.length ? days[days.length - 1].costUsd : 0
}

/** Tasks finished in the last 7 days of the list. */
export function tasksThisWeek(days: readonly DayStats[]): number {
  return days.slice(-7).reduce((a, d) => a + d.tasksDone, 0)
}

export interface ActivityPoint {
  label: string
  value: number
}

/** Sessions + commits per day for the card sparkline (last `n` days, oldest first). */
export function activityPoints(days: readonly DayStats[], n = 7): ActivityPoint[] {
  return days.slice(-n).map((d) => ({ label: fmtDay(d.day), value: d.sessions + d.commits }))
}

export const hasActivity = (points: readonly ActivityPoint[]): boolean => points.some((p) => p.value > 0)

/** Whole days since `last` (ms), or null when it is unknown. */
export function idleDays(last: number | null, now: number): number | null {
  if (last === null || !Number.isFinite(last)) return null
  return Math.max(0, Math.floor((now - last) / 86_400_000))
}

export type CardStateKind = 'needs' | 'failed' | 'running' | 'idle'

export interface CardState {
  kind: CardStateKind
  label: string
}

/** One state per project card: needs you beats failed beats running beats idle. Never by colour alone: the label says it. */
export function cardState(c: { waiting: number; failed: number; running: number; idle: number | null }): CardState {
  if (c.waiting > 0) return { kind: 'needs', label: 'Needs you' }
  if (c.failed > 0) return { kind: 'failed', label: 'Failed' }
  if (c.running > 0) return { kind: 'running', label: 'Running' }
  if (c.idle === null) return { kind: 'idle', label: 'Idle' }
  if (c.idle < 1) return { kind: 'idle', label: 'Idle today' }
  return { kind: 'idle', label: c.idle === 1 ? 'Idle 1 day' : `Idle ${c.idle} days` }
}

/** The most urgent items of the last report across all its cards (permission, then failed, mail...), capped. */
export function attentionItems(last: Report | null, max = 5): ReportItem[] {
  if (!last) return []
  return last.cards
    .flatMap((c) => c.items)
    .sort((a, b) => b.urgency - a.urgency || a.text.localeCompare(b.text))
    .slice(0, max)
}

/** The newest of several timestamps (ms), ignoring missing ones. */
export function latest(...times: Array<number | null | undefined>): number | null {
  const ok = times.filter((t): t is number => typeof t === 'number' && Number.isFinite(t))
  return ok.length ? Math.max(...ok) : null
}
