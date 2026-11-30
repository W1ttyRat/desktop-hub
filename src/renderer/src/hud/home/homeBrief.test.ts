import { describe, expect, it } from 'vitest'
import type { Report } from '@shared/notifications/report'
import type { DayStats } from '@shared/metrics/stats'
import type { Task } from '@shared/notifications/tasks'
import { activityPoints, attentionItems, cardState, greeting, hasActivity, idleDays, latest, spentToday, statusSentence, tasksThisWeek } from './homeBrief'

const task = (o: Partial<Task>): Task => ({
  id: 'a', kind: 'session', path: 'C:/p', name: 'p', state: 'running', summary: '', permission: null, since: 1, ...o
})
const day = (d: string, o: Partial<DayStats> = {}): DayStats => ({
  day: d, costUsd: 0, tokens: 0, sessions: 0, commits: 0, turns: 0, runMs: 0, todosDone: 0, tasksDone: 0, tasksFailed: 0, ...o
})

describe('greeting', () => {
  it('follows the hour', () => {
    expect([2, 8, 14, 20].map(greeting)).toEqual(['Still up', 'Good morning', 'Good afternoon', 'Good evening'])
  })
})

describe('statusSentence', () => {
  it('is quiet with nothing going on', () => {
    expect(statusSentence([])).toBe('All quiet. Nothing is running.')
    expect(statusSentence([task({ state: 'idle' })])).toBe('All quiet. Nothing is running.')
  })
  it('counts running and waiting sessions', () => {
    const t = [task({ id: '1' }), task({ id: '2' }), task({ id: '3', state: 'waiting' })]
    expect(statusSentence(t)).toBe('2 sessions are running. 1 is waiting for your permission.')
  })
  it('words a lone waiting session and failures', () => {
    expect(statusSentence([task({ state: 'waiting' })])).toBe('1 session is waiting for your permission.')
    expect(statusSentence([task({ kind: 'script', state: 'failed' }), task({ id: 'x', state: 'failed' })])).toBe('2 tasks failed.')
    expect(statusSentence([task({})])).toBe('1 session is running.')
  })
})

describe('readouts', () => {
  const days = [day('2026-11-20', { tasksDone: 2 }), day('2026-11-21', { tasksDone: 1, sessions: 1 }), day('2026-11-22', { costUsd: 1.5, commits: 2 })]
  it('takes today as the last day', () => {
    expect(spentToday(days)).toBe(1.5)
    expect(spentToday([])).toBe(0)
  })
  it('sums tasks over the last 7 days only', () => {
    const many = Array.from({ length: 10 }, (_, i) => day(`2026-11-${10 + i}`, { tasksDone: 1 }))
    expect(tasksThisWeek(many)).toBe(7)
    expect(tasksThisWeek(days)).toBe(3)
  })
  it('builds sparkline points from sessions and commits', () => {
    const p = activityPoints(days)
    expect(p.map((x) => x.value)).toEqual([0, 1, 2])
    expect(p[0].label).toBe('Nov 20')
    expect(hasActivity(p)).toBe(true)
    expect(hasActivity(activityPoints([day('2026-11-20')]))).toBe(false)
  })
  it('limits the sparkline window', () => {
    expect(activityPoints(Array.from({ length: 30 }, (_, i) => day(`2026-10-${String((i % 28) + 1).padStart(2, '0')}`)), 7)).toHaveLength(7)
  })
})

describe('idleDays and latest', () => {
  it('counts whole days', () => {
    const now = Date.UTC(2026, 10, 24, 12)
    expect(idleDays(now - 3 * 86_400_000 - 1000, now)).toBe(3)
    expect(idleDays(now - 1000, now)).toBe(0)
    expect(idleDays(now + 5000, now)).toBe(0)
    expect(idleDays(null, now)).toBeNull()
  })
  it('picks the newest known time', () => {
    expect(latest(null, undefined, 5, 9, 2)).toBe(9)
    expect(latest(null, undefined)).toBeNull()
  })
})

describe('attentionItems', () => {
  const item = (id: string, urgency: number) => ({ id, text: id, urgency, target: { kind: 'home', section: 'report' } as const })
  const report = { at: 1, cards: [
    { source: 'git', title: 'g', count: 2, items: [item('a', 30), item('b', 40)] },
    { source: 'tasks', title: 't', count: 1, items: [item('c', 100)] }
  ] } as unknown as Report
  it('merges cards by urgency and caps', () => {
    expect(attentionItems(report).map((i) => i.id)).toEqual(['c', 'b', 'a'])
    expect(attentionItems(report, 2).map((i) => i.id)).toEqual(['c', 'b'])
    expect(attentionItems(null)).toEqual([])
  })
})

describe('cardState', () => {
  const base = { waiting: 0, failed: 0, running: 0, idle: 4 }
  it('ranks needs, failed, running, idle', () => {
    expect(cardState({ ...base, waiting: 1, running: 2, failed: 1 })).toEqual({ kind: 'needs', label: 'Needs you' })
    expect(cardState({ ...base, failed: 1, running: 1 })).toEqual({ kind: 'failed', label: 'Failed' })
    expect(cardState({ ...base, running: 1 })).toEqual({ kind: 'running', label: 'Running' })
  })
  it('words the idle chip', () => {
    expect(cardState(base).label).toBe('Idle 4 days')
    expect(cardState({ ...base, idle: 1 }).label).toBe('Idle 1 day')
    expect(cardState({ ...base, idle: 0 }).label).toBe('Idle today')
    expect(cardState({ ...base, idle: null }).label).toBe('Idle')
  })
})
