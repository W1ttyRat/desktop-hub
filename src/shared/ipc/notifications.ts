// IPC: Task, notification, routine and report contracts.
import type { PhoneSettings, PhoneState } from '../notifications/phone'
import type { NotifySettings, Task } from '../notifications/tasks'
import type { OutsideSettings, OutsideState } from '../notifications/outside'
import type { Briefing, RoutineSettings, RoutinesState } from '../notifications/routines'
import type { Report, ReportSettings, ReportState } from '../notifications/report'
import type { PcNotifySettings, PcNotifySource, PcNotifyState } from '../notifications/pcnotify'

/** Part of `window.hub`; see HubApi in ./index. */
export interface NotificationsApi {
  tasks: {
    /** Every session/script task main knows about (idle sessions included; filter with `isListed`). */
    list(): Promise<Task[]>
    onChange(cb: (tasks: Task[]) => void): () => void
    /** Clear a done or failed task, if it is still in the state that started at `since`. */
    dismiss(id: string, since: number): Promise<void>
    /** A toast was clicked: open this task's tab or project page. */
    onFocus(cb: (f: { id: string; kind: Task['kind']; path: string }) => void): () => void
    getSettings(): Promise<NotifySettings>
    setSettings(s: NotifySettings): Promise<NotifySettings>
  }
  /** Claude sessions outside the hub (phase 70). */
  outside: {
    get(): Promise<OutsideState>
    set(s: OutsideSettings): Promise<OutsideState>
  }
  phone: {
    get(): Promise<PhoneState>
    set(s: PhoneSettings): Promise<PhoneState>
    /** Store (or clear with null) the ntfy topic. It is write-only: it never comes back. */
    setTopic(topic: string | null): Promise<PhoneState>
    /** Send a test message now; resolves with the new state (last result included). */
    test(): Promise<PhoneState>
    onState(cb: (s: PhoneState) => void): () => void
  }
  pcNotify: {
    get(): Promise<PcNotifyState>
    set(s: PcNotifySettings): Promise<PcNotifyState>
    /** A new PC notification arrived from an enabled source (no content). */
    onEvent(cb: (e: { source: PcNotifySource }) => void): () => void
    onState(cb: (s: PcNotifyState) => void): () => void
  }
  routines: {
    get(): Promise<RoutinesState>
    set(s: RoutineSettings): Promise<RoutinesState>
    /** Run the morning briefing now (counts as a run). */
    runNow(): Promise<RoutinesState>
    onState(cb: (s: RoutinesState) => void): () => void
    /** A briefing just finished (scheduled or manual); the mascot greets. */
    onBriefing(cb: (b: Briefing) => void): () => void
  }
  report: {
    get(): Promise<ReportState>
    set(s: ReportSettings): Promise<ReportState>
    /** Build the attention report now (counts as the day's run). */
    runNow(): Promise<ReportState>
    onState(cb: (s: ReportState) => void): () => void
    /** A report just finished (scheduled or manual); the mascot greets. */
    onDone(cb: (r: Report) => void): () => void
    /** The report toast was clicked: show the report page. */
    onShow(cb: () => void): () => void
  }
}

export const notificationsChannels = {
  pcNotifyGet: 'pcnotify:get',
  pcNotifySet: 'pcnotify:set',
  pcNotifyEvent: 'pcnotify:event',
  pcNotifyState: 'pcnotify:state',
  routinesGet: 'routines:get',
  routinesSet: 'routines:set',
  routinesRun: 'routines:run',
  routinesState: 'routines:state',
  routinesBriefing: 'routines:briefing',
  reportGet: 'report:get',
  reportSet: 'report:set',
  reportRun: 'report:run',
  reportState: 'report:state',
  reportDone: 'report:done',
  reportShow: 'report:show',
  tasksList: 'tasks:list',
  tasksChanged: 'tasks:changed',
  tasksFocus: 'tasks:focus',
  tasksDismiss: 'tasks:dismiss',
  tasksGetSettings: 'tasks:get-settings',
  tasksSetSettings: 'tasks:set-settings',
  outsideGet: 'outside:get',
  outsideSet: 'outside:set',
  phoneGet: 'phone:get',
  phoneSet: 'phone:set',
  phoneSetTopic: 'phone:set-topic',
  phoneTest: 'phone:test',
  phoneState: 'phone:state'
} as const
