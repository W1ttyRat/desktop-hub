/**
 * "Needs your attention" report (phase 21): on the first launch of the day the hub gathers a few sources into
 * one report. Pure helpers shared by main (sources, runner), renderer and tests; no Electron here.
 */
import type { Briefing } from './routines'
import { pathKey, type Task } from './tasks'

export type ReportSource = 'mail' | 'notifications' | 'git' | 'todos' | 'tasks'

export const REPORT_SOURCES: ReportSource[] = ['tasks', 'mail', 'notifications', 'git', 'todos']

export const SOURCE_LABEL: Record<ReportSource, string> = {
  tasks: 'Needs you in the hub',
  mail: 'Outlook mail',
  notifications: 'Missed Windows notifications',
  git: 'Git activity',
  todos: 'Open todos'
}

export interface ReportSettings {
  /** Build the report on the first launch of each day. */
  enabled: boolean
  /** Register the hub as a Windows login item (installed build only). */
  autoStart: boolean
  sources: Record<ReportSource, boolean>
  /** Also read notification titles/text (mail subjects and senders). Memory only, never stored. Off by default. */
  subjects: boolean
  toast: boolean
  /** Epoch ms of the last report (manual runs count); null = never. */
  lastRun: number | null
}

export const DEFAULT_REPORT: ReportSettings = {
  enabled: false,
  autoStart: false,
  sources: { tasks: true, mail: true, notifications: true, git: true, todos: true },
  subjects: false,
  toast: true,
  lastRun: null
}

export function sanitizeReport(raw: unknown): ReportSettings {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const b = (k: 'enabled' | 'autoStart' | 'subjects' | 'toast'): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : DEFAULT_REPORT[k])
  const src = typeof o.sources === 'object' && o.sources !== null ? (o.sources as Record<string, unknown>) : {}
  const sources = { ...DEFAULT_REPORT.sources }
  for (const k of REPORT_SOURCES) if (typeof src[k] === 'boolean') sources[k] = src[k] as boolean
  const lastRun = typeof o.lastRun === 'number' && Number.isFinite(o.lastRun) && o.lastRun > 0 ? o.lastRun : null
  return { enabled: b('enabled'), autoStart: b('autoStart'), sources, subjects: b('subjects'), toast: b('toast'), lastRun }
}

export const anySource = (s: ReportSettings): boolean => REPORT_SOURCES.some((k) => s.sources[k])

const startOfDay = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/**
 * Due on a launch when enabled, at least one source is on, and no report was made yet today.
 * Checked only at launch (not on a timer), so "first launch of the day" is literal.
 */
export function isReportDue(s: ReportSettings, now: Date): boolean {
  if (!s.enabled || !anySource(s)) return false
  return s.lastRun === null || s.lastRun < startOfDay(now)
}

/** True when this process was started by the Windows login item. */
export const isStartupLaunch = (argv: readonly string[]): boolean => argv.includes('--startup')

export type ReportTarget =
  | { kind: 'task'; id: string; taskKind: Task['kind']; path: string }
  | { kind: 'project'; path: string }
  | { kind: 'home'; section: 'scratch' | 'alerts' | 'routines' | 'projects' }

export interface ReportItem {
  id: string
  text: string
  /** Notification text read with the user's opt-in; memory only (see `stripDetails`). */
  detail?: string
  /** Higher = more urgent; orders items inside a card and cards in the report. */
  urgency: number
  target: ReportTarget
}

export interface ReportCard {
  source: ReportSource
  title: string
  /** True count (items below may be capped). */
  count: number
  items: ReportItem[]
  /** The source could not be read; the card says why instead of listing items. */
  error?: string
}

export interface Report {
  at: number
  cards: ReportCard[]
}

export const MAX_ITEMS = 8

export const URGENCY = { permission: 100, failed: 90, mail: 70, notification: 50, dirty: 40, commits: 30, todo: 20 } as const

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`
const byUrgency = (a: ReportItem, b: ReportItem): number => b.urgency - a.urgency || a.text.localeCompare(b.text)
const capped = (items: ReportItem[]): ReportItem[] => [...items].sort(byUrgency).slice(0, MAX_ITEMS)

/** Outside tasks are left out: their text comes from session logs, which must never be stored or sent. */
export function tasksCard(tasks: Task[]): ReportCard {
  const items: ReportItem[] = tasks.flatMap((t): ReportItem[] => {
    if (t.outside) return []
    if (t.state !== 'waiting' && t.state !== 'failed') return []
    const target: ReportTarget = { kind: 'task', id: t.id, taskKind: t.kind, path: t.path }
    return [{ id: `task:${t.id}`, text: `${t.name}: ${t.summary}`, urgency: t.state === 'waiting' ? URGENCY.permission : URGENCY.failed, target }]
  })
  return { source: 'tasks', title: SOURCE_LABEL.tasks, count: items.length, items: capped(items) }
}

export interface OpenTodos {
  /** Project path, or null for the global scratch list. */
  path: string | null
  name: string
  open: string[]
}

export function todosCard(lists: OpenTodos[]): ReportCard {
  const items: ReportItem[] = lists
    .filter((l) => l.open.length > 0)
    .map((l) => ({
      id: `todo:${l.path === null ? '::scratch' : pathKey(l.path)}`,
      text: `${l.name}: ${plural(l.open.length, 'open todo')}, e.g. “${l.open[0]}”`,
      urgency: URGENCY.todo + Math.min(l.open.length, 19),
      target: l.path === null ? ({ kind: 'home', section: 'scratch' } as const) : ({ kind: 'project', path: l.path } as const)
    }))
  const count = lists.reduce((n, l) => n + l.open.length, 0)
  return { source: 'todos', title: SOURCE_LABEL.todos, count, items: capped(items) }
}

export function gitCard(b: Briefing): ReportCard {
  const items: ReportItem[] = b.projects.map((p) => {
    const bits = [p.count > 0 ? plural(p.count, 'new commit') : '', p.dirty > 0 ? `${p.dirty} uncommitted` : ''].filter(Boolean)
    return {
      id: `git:${pathKey(p.path)}`,
      text: `${p.name}: ${bits.join(', ')}`,
      urgency: p.dirty > 0 ? URGENCY.dirty : URGENCY.commits,
      target: { kind: 'project', path: p.path } as const
    }
  })
  return { source: 'git', title: SOURCE_LABEL.git, count: items.length, items: capped(items) }
}

/** One toast waiting in the Windows action center. `title`/`text` are only present when the user opted in. */
export interface WaitingToast {
  app: string
  title?: string
  text?: string
}

export const isOutlookApp = (appId: string): boolean => /outlook|olk/i.test(appId)

/** Friendly app name from an AppUserModelId such as "Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows". */
export function appLabel(appId: string): string {
  if (isOutlookApp(appId)) return 'Outlook'
  const tail = (appId.split('!').pop() ?? appId).replace(/\.exe$/i, '')
  const base = (tail.split('.').pop() ?? tail).replace(/_[a-z0-9]{13}$/i, '')
  return base || appId
}

const toastLine = (t: WaitingToast): string => [t.title, t.text].filter(Boolean).join(' – ')

/** Splits the action-center snapshot into the Outlook (mail) card and the other-apps card. */
export function notificationCards(toasts: WaitingToast[], error?: string): { mail: ReportCard; notifications: ReportCard } {
  const mailToasts = toasts.filter((t) => isOutlookApp(t.app))
  const other = toasts.filter((t) => !isOutlookApp(t.app))
  const target: ReportTarget = { kind: 'home', section: 'alerts' }
  // Without the subjects opt-in nothing identifies a mail, so ten toasts collapse into one line instead of ten identical ones.
  const mailItems: ReportItem[] = mailToasts.some((t) => toastLine(t))
    ? mailToasts.map((t, i) => ({ id: `mail:${i}`, text: 'Outlook', detail: toastLine(t) || undefined, urgency: URGENCY.mail, target }))
    : mailToasts.length > 0
      ? [{ id: 'mail:all', text: `${plural(mailToasts.length, 'Outlook notification')} waiting`, urgency: URGENCY.mail, target }]
      : []
  const groups = new Map<string, WaitingToast[]>()
  for (const t of other) groups.set(appLabel(t.app), [...(groups.get(appLabel(t.app)) ?? []), t])
  const otherItems: ReportItem[] = [...groups.entries()].map(([name, list]) => {
    const first = list.map(toastLine).find(Boolean)
    return {
      id: `notif:${name}`,
      text: `${name}: ${plural(list.length, 'notification')}`,
      detail: first,
      urgency: URGENCY.notification + Math.min(list.length, 19),
      target
    }
  })
  return {
    mail: { source: 'mail', title: SOURCE_LABEL.mail, count: mailToasts.length, items: capped(mailItems), ...(error ? { error } : {}) },
    notifications: { source: 'notifications', title: SOURCE_LABEL.notifications, count: other.length, items: capped(otherItems), ...(error ? { error } : {}) }
  }
}

const cardUrgency = (c: ReportCard): number => Math.max(0, ...c.items.map((i) => i.urgency))

/** Cards with something to say (or an error), most urgent first; ties keep the fixed source order. */
export function buildReport(at: number, cards: ReportCard[]): Report {
  const order = (c: ReportCard): number => REPORT_SOURCES.indexOf(c.source)
  const kept = cards.filter((c) => c.count > 0 || c.error)
  return { at, cards: kept.sort((a, b) => cardUrgency(b) - cardUrgency(a) || order(a) - order(b)) }
}

export function reportSummary(r: Report): string {
  const ok = r.cards.filter((c) => !c.error && c.count > 0)
  if (ok.length === 0) return 'Nothing needs your attention.'
  const part = (c: ReportCard): string => {
    switch (c.source) {
      case 'tasks': return `${c.count} in the hub need${c.count === 1 ? 's' : ''} you`
      case 'mail': return plural(c.count, 'Outlook notification')
      case 'notifications': return plural(c.count, 'missed notification')
      case 'git': return `${plural(c.count, 'project')} with git changes`
      case 'todos': return plural(c.count, 'open todo')
    }
  }
  return ok.map(part).join(' · ')
}

/** Drops every `detail` (notification text) before the report is stored on disk. Counts, app names and texts of local data stay. */
export function stripDetails(r: Report): Report {
  return {
    at: r.at,
    cards: r.cards.map((c) => ({ ...c, items: c.items.map(({ detail: _detail, ...i }) => i) }))
  }
}

export interface ReportState {
  settings: ReportSettings
  running: boolean
  last: Report | null
  /** Auto-start can only be registered from an installed (packaged) build. */
  autoStartAvailable: boolean
}

/** One line of the notification snapshot child's stdout. */
export type SnapshotLine = { t: 'status'; value: string } | { t: 'snap'; items: WaitingToast[] } | { t: 'error'; message: string }

export function parseSnapshotLine(line: string, withText: boolean): SnapshotLine | null {
  try {
    const o = JSON.parse(line) as Record<string, unknown>
    if (o.t === 'status' && typeof o.value === 'string') return { t: 'status', value: o.value }
    if (o.t === 'error' && typeof o.message === 'string') return { t: 'error', message: o.message }
    if (o.t === 'snap') {
      const raw = Array.isArray(o.items) ? o.items : o.items ? [o.items] : [] // ConvertTo-Json unwraps 1-element arrays
      const items = raw.flatMap((i): WaitingToast[] => {
        const r = i as Record<string, unknown> | null
        if (!r || typeof r.app !== 'string') return []
        const t: WaitingToast = { app: r.app }
        if (withText) {
          if (typeof r.title === 'string' && r.title) t.title = r.title.slice(0, 200)
          if (typeof r.text === 'string' && r.text) t.text = r.text.slice(0, 200)
        }
        return [t]
      })
      return { t: 'snap', items }
    }
  } catch {
    /* PowerShell noise */
  }
  return null
}
