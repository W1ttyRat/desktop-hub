import { app, BrowserWindow, ipcMain, Notification } from 'electron'
import { IPC } from '@shared/ipc'
import {
  buildReport, gitCard, isReportDue, notificationCards, reportSummary, sanitizeReport, stripDetails, tasksCard, todosCard,
  type OpenTodos, type Report, type ReportCard, type ReportSettings, type ReportState
} from '@shared/notifications/report'
import { reportMessage } from '@shared/notifications/phone'
import { sinceFor } from '@shared/notifications/routines'
import { notifyPhone } from '../phone/phoneIpc'
import { listVisibleProjects } from '../projects/service'
import { createNotesStore } from '../store/notes'
import { runGitBriefing } from '../routines/gitBriefing'
import { settings } from '../store/settings'
import { tracker } from '../tasks/tasksIpc'
import { readWaitingToasts } from './snapshot'

export interface ReportDeps {
  /** True when the HUD is visible and focused: the user is looking, so no toast. */
  hudFocused: () => boolean
  showHud: () => void
  log?: (line: string) => void
}

let running = false
let deps: ReportDeps | null = null
/** The full report (notification text included) lives only here; disk gets `stripDetails`. */
let memory: Report | null = null
const live = new Set<Notification>()

const get = (): ReportSettings => sanitizeReport(settings().get('report'))
const autoStartAvailable = (): boolean => app.isPackaged && process.platform === 'win32'
const lastStored = (): Report | null => (settings().get('reportLast') as Report | null) ?? null
const state = (): ReportState => ({ settings: get(), running, last: memory ?? lastStored(), autoStartAvailable: autoStartAvailable() })

function broadcast(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload)
}

/** Registers (or removes) the Windows login item. Only an installed build: in dev it would register electron.exe. */
export function applyLoginItem(on: boolean): void {
  if (!autoStartAvailable()) return
  app.setLoginItemSettings({ openAtLogin: on, args: on ? ['--startup'] : [] })
}

async function gatherTodos(): Promise<OpenTodos[]> {
  const notes = createNotesStore()
  const lists: OpenTodos[] = [{ path: null, name: 'Scratch list', open: notes.get(null).todos.filter((t) => !t.done).map((t) => t.text) }]
  for (const p of await listVisibleProjects()) {
    lists.push({ path: p.path, name: p.name, open: notes.get(p.path).todos.filter((t) => !t.done).map((t) => t.text) })
  }
  return lists
}

async function build(s: ReportSettings, now: number): Promise<Report> {
  const cards: ReportCard[] = []
  if (s.sources.tasks) cards.push(tasksCard(tracker.list()))
  if (s.sources.todos) cards.push(todosCard(await gatherTodos()))
  const [git, snap] = await Promise.all([
    s.sources.git
      ? runGitBriefing(await listVisibleProjects(), sinceFor(settings().get('routinesLast')?.at ?? null, now), now)
      : null,
    s.sources.mail || s.sources.notifications ? readWaitingToasts(s.subjects) : null
  ])
  if (git) cards.push(gitCard(git))
  if (snap) {
    const n = notificationCards(snap.toasts, snap.error)
    if (s.sources.mail) cards.push(n.mail)
    if (s.sources.notifications) cards.push(n.notifications)
  }
  return buildReport(now, cards)
}

function toast(r: Report): void {
  notifyPhone('report', `report:${r.at}`, (hide) => reportMessage('report', reportSummary(r), hide))
  if (!deps || !get().toast || deps.hudFocused() || !Notification.isSupported()) return
  const title = 'Needs your attention'
  const body = reportSummary(r)
  deps.log?.(`[report] toast: ${title}: ${body}`)
  const n = new Notification({ title, body })
  live.add(n) // keep a reference: a collected Notification never fires 'click'
  n.on('close', () => live.delete(n))
  n.on('click', () => {
    live.delete(n)
    deps?.showHud()
    broadcast(IPC.reportShow, null)
  })
  n.show()
}

/** One report. Overlapping calls are ignored; a run always stamps `lastRun`, even when it fails (no retry loop). */
async function runReport(): Promise<void> {
  if (running) return
  running = true
  broadcast(IPC.reportState, state())
  const now = Date.now()
  try {
    const r = await build(get(), now)
    memory = r
    settings().set('reportLast', stripDetails(r))
    deps?.log?.(`[report] ${reportSummary(r)}`)
    broadcast(IPC.reportDone, r)
    toast(r)
  } catch (e) {
    deps?.log?.(`[report] failed: ${e instanceof Error ? e.message : String(e)}`)
  } finally {
    settings().set('report', { ...get(), lastRun: now })
    running = false
    broadcast(IPC.reportState, state())
  }
}

export function startReport(d: ReportDeps): void {
  deps = d
  ipcMain.handle(IPC.reportGet, (): ReportState => state())
  ipcMain.handle(IPC.reportSet, (_e, next: unknown): ReportState => {
    // lastRun is owned by the runner, never taken from the renderer.
    const clean = { ...sanitizeReport(next), lastRun: get().lastRun }
    settings().set('report', clean)
    applyLoginItem(clean.autoStart)
    return state()
  })
  ipcMain.handle(IPC.reportRun, async (): Promise<ReportState> => {
    await runReport()
    return state()
  })
  applyLoginItem(get().autoStart) // keeps the registered exe path current after a reinstall or update
  // First launch of the day only; the delay lets the project scan settle. Not on a timer.
  setTimeout(() => {
    if (!running && isReportDue(get(), new Date())) void runReport()
  }, 5000)
}
