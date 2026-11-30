import { describe, expect, it } from 'vitest'
import {
  appLabel, buildReport, DEFAULT_REPORT, gitCard, isReportDue, isStartupLaunch, notificationCards, parseSnapshotLine,
  reportSummary, sanitizeReport, stripDetails, tasksCard, todosCard, type ReportSettings
} from './report'
import type { Task } from './tasks'
import type { Briefing } from './routines'

const on: ReportSettings = { ...DEFAULT_REPORT, enabled: true }
const at = (d: string, hm: string): Date => new Date(`${d}T${hm}:00`)
const task = (o: Partial<Task>): Task => ({ id: 'a', kind: 'session', path: 'C:\\p', name: 'P', state: 'idle', summary: '', permission: null, since: 0, ...o })
const OUTLOOK = 'Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows'

describe('sanitizeReport', () => {
  it('falls back to defaults on junk', () => {
    expect(sanitizeReport(null)).toEqual(DEFAULT_REPORT)
    expect(sanitizeReport({ enabled: 'x', sources: { git: 'no' }, lastRun: -1 })).toEqual(DEFAULT_REPORT)
  })
  it('keeps valid switches', () => {
    const s = sanitizeReport({ enabled: true, subjects: true, sources: { git: false }, lastRun: 9 })
    expect(s).toMatchObject({ enabled: true, subjects: true, lastRun: 9 })
    expect(s.sources).toMatchObject({ git: false, mail: true })
  })
})

describe('isReportDue (once per day)', () => {
  it('is off when disabled or with every source off', () => {
    expect(isReportDue(DEFAULT_REPORT, at('2026-11-23', '09:00'))).toBe(false)
    const none = { ...on, sources: { tasks: false, mail: false, notifications: false, git: false, todos: false } }
    expect(isReportDue(none, at('2026-11-23', '09:00'))).toBe(false)
  })
  it('is due on the first launch of a day, not on later ones', () => {
    expect(isReportDue(on, at('2026-11-23', '07:00'))).toBe(true)
    const ran = { ...on, lastRun: at('2026-11-23', '07:01').getTime() }
    expect(isReportDue(ran, at('2026-11-23', '18:00'))).toBe(false)
    expect(isReportDue(ran, at('2026-11-24', '00:05'))).toBe(true)
  })
  it('also runs on weekends', () => {
    expect(isReportDue(on, at('2026-11-28', '09:00'))).toBe(true)
  })
})

describe('isStartupLaunch', () => {
  it('detects the login item argument', () => {
    expect(isStartupLaunch(['app.exe', '--startup'])).toBe(true)
    expect(isStartupLaunch(['app.exe'])).toBe(false)
  })
})

describe('tasksCard', () => {
  it('leaves outside sessions out, since their text comes from logs that are never stored or sent', () => {
    const c = tasksCard([task({ id: '1', state: 'waiting', outside: true }), task({ id: '2', state: 'failed', outside: true })])
    expect(c).toMatchObject({ count: 0, items: [] })
  })

  it('lists only waiting and failed, waiting first', () => {
    const c = tasksCard([
      task({ id: '1', state: 'running', summary: 'x' }),
      task({ id: '2', state: 'failed', summary: 'exit 1', kind: 'script' }),
      task({ id: '3', state: 'waiting', summary: 'Waiting: allow Bash?' })
    ])
    expect(c.count).toBe(2)
    expect(c.items.map((i) => i.id)).toEqual(['task:3', 'task:2'])
    expect(c.items[0]?.target).toMatchObject({ kind: 'task', id: '3' })
  })
})

describe('todosCard', () => {
  it('counts open todos, jumps to the project or scratch', () => {
    const c = todosCard([
      { path: 'C:\\a', name: 'a', open: ['one'] },
      { path: null, name: 'Scratch', open: ['x', 'y'] },
      { path: 'C:\\b', name: 'b', open: [] }
    ])
    expect(c.count).toBe(3)
    expect(c.items).toHaveLength(2)
    expect(c.items[0]?.target).toEqual({ kind: 'home', section: 'scratch' })
    expect(c.items[1]?.target).toEqual({ kind: 'project', path: 'C:\\a' })
  })
})

describe('gitCard', () => {
  it('ranks uncommitted work above plain commits', () => {
    const b: Briefing = {
      at: 1, since: 0, totalCommits: 3,
      projects: [
        { name: 'x', path: 'C:\\x', count: 3, commits: [], dirty: 0 },
        { name: 'y', path: 'C:\\y', count: 0, commits: [], dirty: 2 }
      ]
    }
    expect(gitCard(b).items.map((i) => i.text)).toEqual(['y: 2 uncommitted', 'x: 3 new commits'])
  })
})

describe('notificationCards', () => {
  const toasts = [{ app: OUTLOOK }, { app: OUTLOOK, title: 'Bob', text: 'Lunch?' }, { app: 'Slack.exe' }, { app: 'Slack.exe' }]
  it('splits Outlook from other apps and groups the others', () => {
    const { mail, notifications } = notificationCards(toasts)
    expect(mail.count).toBe(2)
    expect(mail.items.map((i) => i.detail).sort()).toEqual(['Bob – Lunch?', undefined])
    expect(notifications.count).toBe(2)
    expect(notifications.items[0]?.text).toBe('Slack: 2 notifications')
  })
  it('collapses unidentified mail into one line', () => {
    const { mail } = notificationCards([{ app: OUTLOOK }, { app: OUTLOOK }, { app: OUTLOOK }])
    expect(mail.count).toBe(3)
    expect(mail.items.map((i) => i.text)).toEqual(['3 Outlook notifications waiting'])
  })
  it('carries an error on both cards', () => {
    expect(notificationCards([], 'denied').mail.error).toBe('denied')
  })
  it('labels apps', () => {
    expect(appLabel(OUTLOOK)).toBe('Outlook')
    expect(appLabel('Chrome')).toBe('Chrome')
  })
})

describe('buildReport', () => {
  it('drops empty cards and orders by urgency', () => {
    const { mail } = notificationCards([{ app: OUTLOOK }])
    const r = buildReport(5, [
      todosCard([{ path: 'C:\\a', name: 'a', open: ['t'] }]),
      gitCard({ at: 1, since: 0, projects: [], totalCommits: 0 }),
      mail
    ])
    expect(r.cards.map((c) => c.source)).toEqual(['mail', 'todos'])
  })
  it('keeps an erroring source so the user sees why it is empty', () => {
    expect(buildReport(5, [notificationCards([], 'denied').mail]).cards).toHaveLength(1)
  })
  it('summarizes, and says so when empty', () => {
    expect(reportSummary(buildReport(1, []))).toBe('Nothing needs your attention.')
    const r = buildReport(1, [tasksCard([task({ state: 'waiting', summary: 's' })]), todosCard([{ path: null, name: 'S', open: ['a', 'b'] }])])
    expect(reportSummary(r)).toBe('1 in the hub needs you · 2 open todos')
  })
})

describe('stripDetails', () => {
  it('removes mail subjects and notification text but keeps counts', () => {
    const c = notificationCards([{ app: OUTLOOK, title: 'Secret', text: 'body' }, { app: 'Slack.exe', title: 'DM', text: 'hi' }])
    const r = buildReport(1, [c.mail, c.notifications])
    const s = JSON.stringify(stripDetails(r))
    expect(s).not.toContain('Secret')
    expect(s).not.toContain('DM')
    expect(stripDetails(r).cards.find((x) => x.source === 'mail')?.count).toBe(1)
    expect(stripDetails(r).cards.find((x) => x.source === 'notifications')?.items[0]?.text).toBe('Slack: 1 notification')
  })
  it('drops detail on cards that only have a count line', () => {
    const r = buildReport(1, [notificationCards([{ app: 'Slack.exe', title: 'line1 zz', text: 'line2 “yy”' }]).notifications])
    expect(JSON.stringify(stripDetails(r))).not.toContain('yy')
  })
})

describe('parseSnapshotLine', () => {
  it('parses a snapshot and drops text unless asked for', () => {
    const line = JSON.stringify({ t: 'snap', items: { app: 'Outlook', title: 'Hi', text: 'There' } })
    expect(parseSnapshotLine(line, false)).toEqual({ t: 'snap', items: [{ app: 'Outlook' }] })
    expect(parseSnapshotLine(line, true)).toEqual({ t: 'snap', items: [{ app: 'Outlook', title: 'Hi', text: 'There' }] })
  })
  it('handles empty, status, error and noise', () => {
    expect(parseSnapshotLine('{"t":"snap","items":null}', false)).toEqual({ t: 'snap', items: [] })
    expect(parseSnapshotLine('{"t":"status","value":"Denied"}', false)).toEqual({ t: 'status', value: 'Denied' })
    expect(parseSnapshotLine('{"t":"error","message":"x"}', false)).toEqual({ t: 'error', message: 'x' })
    expect(parseSnapshotLine('garbage', false)).toBeNull()
  })
})
