import { BrowserWindow, ipcMain, nativeImage, Notification } from 'electron'
import { IPC } from '@shared/ipc'
import { sanitizeNotify, shouldToast, summarize, toastText, type NotifySettings, type Task, type TaskSummary } from '@shared/notifications/tasks'
import { taskMessage } from '@shared/notifications/phone'
import { notifyPhone } from '../phone/phoneIpc'
import { settings } from '../store/settings'
import { logStat } from '../stats/statsIpc'
import { TaskTracker, type TaskChange } from './tracker'
import { dotBitmap, type Rgb } from './badge'
import { createTaskbarSignals, type TaskbarSignals } from './taskbar'

/** The one tracker: sessionIpc and terminalIpc feed it, the HUD reads it over IPC. */
export const tracker = new TaskTracker()

const getNotify = (): NotifySettings => sanitizeNotify(settings().get('notify'))

function broadcast(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload)
}

export function registerTasksIpc(): void {
  ipcMain.handle(IPC.tasksList, (): Task[] => tracker.list())
  ipcMain.handle(IPC.tasksDismiss, (_e, id: unknown, since: unknown) => {
    if (typeof id === 'string' && typeof since === 'number') tracker.dismiss(id, since)
  })
  ipcMain.handle(IPC.tasksGetSettings, (): NotifySettings => getNotify())
  ipcMain.handle(IPC.tasksSetSettings, (_e, next: unknown): NotifySettings => {
    const clean = sanitizeNotify(next)
    settings().set('notify', clean)
    return clean
  })
}

/** 16 px overlay drawn at 2x so it stays sharp on scaled displays. */
const overlayIcon = (color: Rgb): Electron.NativeImage =>
  nativeImage.createFromBitmap(dotBitmap(32, color), { width: 32, height: 32, scaleFactor: 2 })

export const taskbarFor = (win: BrowserWindow): TaskbarSignals =>
  createTaskbarSignals(win, overlayIcon, () => getNotify().flash)

export interface TaskAlertDeps {
  /** True when the HUD is visible and focused: the user is looking, so no toast. */
  hudFocused: () => boolean
  /** Bring the HUD forward (also hides the pet). */
  showHud: () => void
  onSummary: (s: TaskSummary) => void
  taskbar: TaskbarSignals
  now?: () => Date
  /** Test/diagnostic hook: called for every toast that is shown. */
  log?: (line: string) => void
}

/** Toasts, taskbar signals and summary push for the tray. Click on a toast focuses the HUD and tells it which task to open. */
export function startTaskAlerts(d: TaskAlertDeps): void {
  const live = new Set<Notification>()
  const toast = (c: NonNullable<TaskChange['toast']>): void => {
    // Phone push has its own switches; one message per (kind, task, state change), never blocks the toast.
    notifyPhone(c.kind, `${c.kind}:${c.task.id}:${c.task.since}`, (hide) => taskMessage(c.kind, c.task, hide))
    const nowD = (d.now ?? ((): Date => new Date()))()
    if (!shouldToast(getNotify(), c.kind, nowD.getHours() * 60 + nowD.getMinutes())) return
    if (d.hudFocused() || !Notification.isSupported()) return
    const { title, body } = toastText(c.kind, c.task)
    d.log?.(`[toast] ${c.kind}: ${title}`)
    const n = new Notification({ title, body, silent: c.kind === 'finished' })
    live.add(n) // keep a reference: a collected Notification never fires 'click'
    n.on('close', () => live.delete(n))
    n.on('click', () => {
      live.delete(n)
      d.showHud()
      broadcast(IPC.tasksFocus, { id: c.task.id, kind: c.task.kind, path: c.task.path })
    })
    n.show()
  }
  tracker.onChange((c) => {
    broadcast(IPC.tasksChanged, c.tasks)
    d.onSummary(summarize(c.tasks))
    d.taskbar.update(c.tasks)
    if (c.toast) d.taskbar.flash(c.toast.task)
    // Outside sessions only move the list and the mascot: their own app does the notifying.
    if (c.toast && !c.toast.task.outside) {
      if (c.toast.kind === 'finished') logStat('task-done', c.toast.task.path)
      else if (c.toast.kind === 'failed') logStat('task-failed', c.toast.task.path)
      toast(c.toast)
    }
  })
}
