import { BrowserWindow, ipcMain, Notification } from 'electron'
import { IPC } from '@shared/ipc'
import { briefingSummary, isDue, sanitizeRoutines, sinceFor, type Briefing, type RoutineSettings, type RoutinesState } from '@shared/notifications/routines'
import { listVisibleProjects } from '../projects/service'
import { reportMessage } from '@shared/notifications/phone'
import { notifyPhone } from '../phone/phoneIpc'
import { settings } from '../store/settings'
import { runGitBriefing } from './gitBriefing'

export interface RoutinesDeps {
  /** True when the HUD is visible and focused: the user is looking, so no toast. */
  hudFocused: () => boolean
  showHud: () => void
  log?: (line: string) => void
}

const CHECK_EVERY_MS = 60_000
let running = false
let timer: NodeJS.Timeout | null = null
let deps: RoutinesDeps | null = null
const live = new Set<Notification>()

const get = (): RoutineSettings => sanitizeRoutines(settings().get('routines'))
const last = (): Briefing | null => (settings().get('routinesLast') as Briefing | null) ?? null
const state = (): RoutinesState => ({ settings: get(), running, last: last() })

function broadcast(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload)
}

function toast(b: Briefing): void {
  notifyPhone('briefing', `briefing:${b.at}`, (hide) => reportMessage('briefing', briefingSummary(b), hide))
  if (!deps || !get().toast || deps.hudFocused() || !Notification.isSupported()) return
  const title = 'Morning briefing'
  const body = briefingSummary(b)
  deps.log?.(`[routine] toast: ${title}: ${body}`)
  const n = new Notification({ title, body })
  live.add(n) // keep a reference: a collected Notification never fires 'click'
  n.on('close', () => live.delete(n))
  n.on('click', () => {
    live.delete(n)
    deps?.showHud()
  })
  n.show()
}

/** One briefing. Overlapping calls (timer + button) are ignored; a run always stamps `lastRun`, even if it fails. */
async function runBriefing(): Promise<void> {
  if (running) return
  running = true
  broadcast(IPC.routinesState, state())
  const now = Date.now()
  try {
    const since = sinceFor(get().lastRun, now)
    const briefing = await runGitBriefing(await listVisibleProjects(), since, now)
    settings().set('routinesLast', briefing)
    deps?.log?.(`[routine] briefing: ${briefingSummary(briefing)}`)
    broadcast(IPC.routinesBriefing, briefing)
    toast(briefing)
  } catch (e) {
    deps?.log?.(`[routine] briefing failed: ${e instanceof Error ? e.message : String(e)}`)
  } finally {
    settings().set('routines', { ...get(), lastRun: now })
    running = false
    broadcast(IPC.routinesState, state())
  }
}

function check(): void {
  if (!running && isDue(get(), new Date())) void runBriefing()
}

export function startRoutines(d: RoutinesDeps): void {
  deps = d
  ipcMain.handle(IPC.routinesGet, (): RoutinesState => state())
  ipcMain.handle(IPC.routinesSet, (_e, next: unknown): RoutinesState => {
    // lastRun is owned by the runner, never taken from the renderer.
    settings().set('routines', { ...sanitizeRoutines(next), lastRun: get().lastRun })
    check() // enabling after the slot has passed runs right away
    return state()
  })
  ipcMain.handle(IPC.routinesRun, async (): Promise<RoutinesState> => {
    await runBriefing()
    return state()
  })
  timer = setInterval(check, CHECK_EVERY_MS)
  setTimeout(check, 5000) // let the project scan settle after launch (catch-up run)
}

export function shutdownRoutines(): void {
  if (timer) clearInterval(timer)
  timer = null
}
