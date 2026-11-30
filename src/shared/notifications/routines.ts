/**
 * Scheduled routines (phase 17). v1 has one built-in routine: the morning briefing of git activity per
 * project since the last briefing. Pure helpers shared by main, renderer and tests; no Electron here.
 */

export interface RoutineSettings {
  enabled: boolean
  /** Local time "HH:MM" the briefing becomes due each day. */
  time: string
  weekdaysOnly: boolean
  /** Desktop toast when a briefing finishes and the HUD is not focused. */
  toast: boolean
  /** Epoch ms of the last briefing (manual runs count); null = never. */
  lastRun: number | null
}

export const DEFAULT_ROUTINES: RoutineSettings = { enabled: false, time: '08:00', weekdaysOnly: true, toast: true, lastRun: null }

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

export function sanitizeRoutines(raw: unknown): RoutineSettings {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const b = (k: 'enabled' | 'weekdaysOnly' | 'toast'): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : DEFAULT_ROUTINES[k])
  const time = typeof o.time === 'string' && TIME_RE.test(o.time) ? o.time : DEFAULT_ROUTINES.time
  const lastRun = typeof o.lastRun === 'number' && Number.isFinite(o.lastRun) && o.lastRun > 0 ? o.lastRun : null
  return { enabled: b('enabled'), time, weekdaysOnly: b('weekdaysOnly'), toast: b('toast'), lastRun }
}

function scheduledToday(time: string, now: Date): Date {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(now)
  d.setHours(h ?? 8, m ?? 0, 0, 0)
  return d
}

/**
 * Due when today's slot has passed and nothing ran since it. A PC that was off at the slot catches up on the
 * next launch (the check also runs every minute while the app is up).
 */
export function isDue(s: RoutineSettings, now: Date): boolean {
  if (!s.enabled) return false
  const day = now.getDay()
  if (s.weekdaysOnly && (day === 0 || day === 6)) return false
  const slot = scheduledToday(s.time, now)
  if (now.getTime() < slot.getTime()) return false
  return s.lastRun === null || s.lastRun < slot.getTime()
}

const DAY = 24 * 60 * 60 * 1000

/** Start of the window a briefing covers: since the last one, at most 7 days back, 24 h when there is none. */
export function sinceFor(lastRun: number | null, now: number): number {
  if (lastRun === null) return now - DAY
  return Math.max(lastRun, now - 7 * DAY)
}

export interface BriefingCommit {
  hash: string
  subject: string
}

export interface BriefingProject {
  name: string
  path: string
  /** Commits in the window on any branch. */
  count: number
  /** Newest first, capped (see MAX_SUBJECTS). */
  commits: BriefingCommit[]
  /** Uncommitted paths right now. */
  dirty: number
}

export interface Briefing {
  at: number
  since: number
  projects: BriefingProject[]
  totalCommits: number
}

export const MAX_SUBJECTS = 5

/** Parses `git log --format=%h%x09%s` output. */
export function parseCommits(out: string): BriefingCommit[] {
  return out
    .split(/\r?\n/)
    .filter(Boolean)
    .flatMap((line): BriefingCommit[] => {
      const i = line.indexOf('\t')
      return i > 0 ? [{ hash: line.slice(0, i), subject: line.slice(i + 1) }] : []
    })
}

export function buildProject(name: string, path: string, commits: BriefingCommit[], dirty: number): BriefingProject {
  return { name, path, count: commits.length, commits: commits.slice(0, MAX_SUBJECTS), dirty }
}

/** Only projects with something to say, busiest first. */
export function buildBriefing(at: number, since: number, projects: BriefingProject[]): Briefing {
  const kept = projects.filter((p) => p.count > 0 || p.dirty > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  return { at, since, projects: kept, totalCommits: kept.reduce((n, p) => n + p.count, 0) }
}

export function briefingSummary(b: Briefing): string {
  if (b.projects.length === 0) return 'Quiet night: no new commits and nothing uncommitted.'
  const withCommits = b.projects.filter((p) => p.count > 0).length
  const c = `${b.totalCommits} new commit${b.totalCommits === 1 ? '' : 's'} in ${withCommits} project${withCommits === 1 ? '' : 's'}`
  const dirty = b.projects.filter((p) => p.dirty > 0).length
  return dirty > 0 ? `${c}, ${dirty} with uncommitted changes.` : `${c}.`
}

export interface RoutinesState {
  settings: RoutineSettings
  running: boolean
  last: Briefing | null
}
