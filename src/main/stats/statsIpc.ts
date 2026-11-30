import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { CLIENT_KINDS, isKind, parseRequest, type StatKind, type StatsData } from '@shared/metrics/stats'
import { pathKey } from '@shared/notifications/tasks'
import type { NoteDoc } from '@shared/projects/notes'
import { dayKey } from '@shared/metrics/usage'
import { listKnownProjectPaths } from '../projects/service'
import { createNotesStore } from '../store/notes'
import { createUsageStore } from '../store/usage'
import { changedFiles, commitTimes } from '../git/gitRun'
import { buildStats, todoChanges } from './aggregate'
import { createStatsStore } from './store'

let store: ReturnType<typeof createStatsStore> | null = null
const events = (): ReturnType<typeof createStatsStore> => (store ??= createStatsStore())

function changed(): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(IPC.statsChanged)
}

/** Log one event (timestamp + kind + project, nothing else). Never throws and never blocks the caller. */
/** App quit: write the buffered events. */
export const flushStats = (): void => store?.flush()

export function logStat(kind: StatKind, project: string | null): void {
  try {
    events().add({ t: Date.now(), kind, project })
    changed()
  } catch (e) {
    console.warn('[stats] not recorded:', e instanceof Error ? e.message : e)
  }
}

export function logTodoChanges(project: string | null, before: NoteDoc, after: NoteDoc): void {
  const c = todoChanges(before, after)
  for (let i = 0; i < Math.min(c.added, 50); i++) logStat('todo-add', project)
  for (let i = 0; i < Math.min(c.done, 50); i++) logStat('todo-done', project)
}

// git over many projects: a short cache and a small concurrency limit, so opening the page is cheap the second time.
const GIT_TTL_MS = 60_000
// One 90-day fetch per project serves every period; in-flight requests are shared, so three panels asking at once cost one scan.
const gitCache = new Map<string, { at: number; times: Promise<number[]> }>()

function commitsFor(path: string): Promise<number[]> {
  const key = pathKey(path)
  const hit = gitCache.get(key)
  if (hit && Date.now() - hit.at < GIT_TTL_MS) return hit.times
  const times = commitTimes(path, 90)
  gitCache.set(key, { at: Date.now(), times })
  return times
}

async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

async function compute(raw: unknown): Promise<StatsData> {
  const req = parseRequest(raw)
  const known = await listKnownProjectPaths()
  const wanted = req.project === null ? known : known.filter((p) => pathKey(p) === pathKey(req.project as string))
  const commits: Array<{ project: string; t: number }> = []
  const per = await pool(wanted, 3, async (p) => ({ p, times: await commitsFor(p) }))
  for (const { p, times } of per) for (const t of times) commits.push({ project: p, t })

  const notes = createNotesStore()
  const docs = [...wanted.map((p) => notes.get(p)), ...(req.project === null ? [notes.get(null)] : [])]
  const all = docs.flatMap((d) => d.todos)
  const todoNow = { open: all.filter((t) => !t.done).length, done: all.filter((t) => t.done).length }
  const files = req.project !== null && wanted[0] ? await changedFiles(wanted[0], req.days) : []

  return buildStats({
    entries: createUsageStore().list(),
    events: events().list(),
    commits,
    files,
    todoNow,
    now: Date.now(),
    req
  })
}

export function registerStatsIpc(): void {
  ipcMain.handle(IPC.statsGet, (_e, req: unknown) => compute(req))
  ipcMain.handle(IPC.statsLog, (_e, kind: unknown) => {
    if (isKind(kind) && CLIENT_KINDS.includes(kind)) logStat(kind, null)
  })
  ipcMain.handle(IPC.statsClear, () => {
    events().clear()
    changed()
  })
  ipcMain.handle(IPC.statsInfo, () => ({ events: events().list().length, today: dayKey(Date.now()) }))
}
