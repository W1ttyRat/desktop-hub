/** Background tasks (phase 15): contracts + pure helpers shared by main (aggregation, toasts) and renderer. */

export type TaskKind = 'session' | 'script'
/** `idle` = a session that is open but has nothing going on (not listed). */
export type TaskState = 'idle' | 'running' | 'waiting' | 'done' | 'failed'

export interface TaskPermission {
  requestId: string
  toolName: string
  /** Short one-line description, e.g. "Bash: npm test". */
  label: string
}

export interface Task {
  /** Tab id (session) or pty id (script). */
  id: string
  kind: TaskKind
  /** Project folder. */
  path: string
  /** Project name for display. */
  name: string
  state: TaskState
  /** Live one-liner: "Editing src/app.ts", "Waiting: allow Bash?", "Running npm test". */
  summary: string
  permission: TaskPermission | null
  /** Changes on every state change; lets the UI tell two finishes of the same task apart. */
  since: number
  /** A Claude session outside the hub (phase 70): shown and reacted to, but not answered or stopped here. */
  outside?: boolean
}

export interface TaskSummary {
  running: number
  waiting: number
  failed: number
  done: number
}

export function summarize(tasks: Iterable<Task>): TaskSummary {
  const s: TaskSummary = { running: 0, waiting: 0, failed: 0, done: 0 }
  for (const t of tasks) if (t.state !== 'idle') s[t.state]++
  return s
}

/** One line for the tray tooltip / mascot, or '' when nothing is going on. */
export function summaryLine(s: TaskSummary): string {
  const parts: string[] = []
  if (s.waiting) parts.push(`${s.waiting} waiting for you`)
  if (s.running) parts.push(`${s.running} running`)
  if (s.failed) parts.push(`${s.failed} failed`)
  return parts.join(', ')
}

/** Tasks that belong in the list: working, waiting, or finished and not yet dismissed. */
export const isListed = (t: Task): boolean => t.state !== 'idle'

export const pathKey = (p: string): string => p.replace(/[\\/]+$/, '').toLowerCase()

const TEXT_MAX = 70
const clip = (s: string, n = TEXT_MAX): string => {
  const one = s.replace(/\s+/g, ' ').trim()
  return one.length > n ? `${one.slice(0, n - 1).trimEnd()}…` : one
}
const base = (p: unknown): string => (typeof p === 'string' ? (p.split(/[\\/]/).filter(Boolean).pop() ?? p) : '')

/** "Editing src/app.ts" style line for a tool call. `input` is the pretty JSON the session event carries. */
export function describeTool(name: string, input: string): string {
  let o: Record<string, unknown> = {}
  try {
    const v: unknown = JSON.parse(input)
    if (typeof v === 'object' && v !== null) o = v as Record<string, unknown>
  } catch {
    /* truncated JSON: fall back to the bare tool name */
  }
  const file = base(o.file_path ?? o.notebook_path ?? o.path)
  switch (name) {
    case 'Bash':
      return typeof o.command === 'string' ? `Running ${clip(o.command, 50)}` : 'Running a command'
    case 'Edit':
    case 'MultiEdit':
      return file ? `Editing ${file}` : 'Editing a file'
    case 'Write':
      return file ? `Writing ${file}` : 'Writing a file'
    case 'Read':
      return file ? `Reading ${file}` : 'Reading a file'
    case 'Glob':
    case 'Grep':
      return typeof o.pattern === 'string' ? `Searching ${clip(o.pattern, 40)}` : 'Searching'
    case 'WebFetch':
    case 'WebSearch':
      return 'Looking something up'
    case 'Task':
    case 'Agent':
      return 'Running a subagent'
    default:
      return `Using ${name}`
  }
}

/** One-line label for a pending permission request. */
export function describePermission(toolName: string, input: string): string {
  if (toolName === 'AskUserQuestion') return 'Answer in the tab'
  const what = describeTool(toolName, input)
  return clip(what.startsWith('Using ') ? toolName : what, 60)
}

/** First non-empty line of an assistant text, clipped. */
export function describeText(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? ''
  return clip(first)
}

// ---- notification settings ----

export interface QuietHours {
  enabled: boolean
  /** "HH:MM", 24h. The window may wrap past midnight. */
  from: string
  to: string
}

export interface NotifySettings {
  /** Master switch for toasts. */
  enabled: boolean
  permission: boolean
  finished: boolean
  failed: boolean
  /** Flash the taskbar button; independent of the toast switches and quiet hours. */
  flash: boolean
  quiet: QuietHours
}

export const DEFAULT_NOTIFY: NotifySettings = {
  enabled: true,
  permission: true,
  finished: true,
  failed: true,
  flash: true,
  quiet: { enabled: false, from: '22:00', to: '08:00' }
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/
const minutes = (hhmm: string): number => {
  const m = HHMM.exec(hhmm)
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0
}

export function sanitizeNotify(v: unknown): NotifySettings {
  const r = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
  const q = typeof r.quiet === 'object' && r.quiet !== null ? (r.quiet as Record<string, unknown>) : {}
  const bool = (x: unknown, d: boolean): boolean => (typeof x === 'boolean' ? x : d)
  const time = (x: unknown, d: string): string => (typeof x === 'string' && HHMM.test(x) ? x : d)
  return {
    enabled: bool(r.enabled, DEFAULT_NOTIFY.enabled),
    permission: bool(r.permission, DEFAULT_NOTIFY.permission),
    finished: bool(r.finished, DEFAULT_NOTIFY.finished),
    failed: bool(r.failed, DEFAULT_NOTIFY.failed),
    flash: bool(r.flash, DEFAULT_NOTIFY.flash),
    quiet: {
      enabled: bool(q.enabled, DEFAULT_NOTIFY.quiet.enabled),
      from: time(q.from, DEFAULT_NOTIFY.quiet.from),
      to: time(q.to, DEFAULT_NOTIFY.quiet.to)
    }
  }
}

/** Is `minuteOfDay` inside the quiet window? from === to means an empty window. */
export function inQuietHours(q: QuietHours, minuteOfDay: number): boolean {
  if (!q.enabled) return false
  const from = minutes(q.from)
  const to = minutes(q.to)
  if (from === to) return false
  return from < to ? minuteOfDay >= from && minuteOfDay < to : minuteOfDay >= from || minuteOfDay < to
}

export type ToastKind = 'permission' | 'finished' | 'failed'

export function shouldToast(s: NotifySettings, kind: ToastKind, minuteOfDay: number): boolean {
  return s.enabled && s[kind] && !inQuietHours(s.quiet, minuteOfDay)
}

/** Toast text for a task event. */
export function toastText(kind: ToastKind, t: Task): { title: string; body: string } {
  const who = t.kind === 'script' ? `${t.name}: ${t.summary || 'script'}` : t.name
  if (kind === 'permission') return { title: `${t.name} needs you`, body: t.permission ? `Allow ${t.permission.label}?` : t.summary }
  if (kind === 'failed') return { title: `${who} failed`, body: t.summary }
  return { title: `${who} finished`, body: t.summary }
}

/** What happened between two states of one task that deserves a toast (or null). */
export function toastFor(prev: Task | undefined, next: Task): ToastKind | null {
  if (next.state === 'waiting' && (prev?.state !== 'waiting' || prev.permission?.requestId !== next.permission?.requestId)) {
    return 'permission'
  }
  if (prev && prev.state !== next.state) {
    if (next.state === 'failed') return 'failed'
    if (next.state === 'done' && (prev.state === 'running' || prev.state === 'waiting')) return 'finished'
  }
  return null
}
