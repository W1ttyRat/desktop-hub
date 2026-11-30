import { useMemo, useState } from 'react'
import { isListed, type Task, type TaskState } from '@shared/notifications/tasks'
import { useTasks, useTaskSummary } from './tasksStore'
import { useShell } from './shellStore'
import { Splitter } from './Splitter'

const ORDER: Record<TaskState, number> = { waiting: 0, running: 1, failed: 2, done: 3, idle: 4 }
const LABEL: Record<TaskState, string> = { waiting: 'waiting', running: 'running', failed: 'failed', done: 'done', idle: 'idle' }

/** Title-bar button with the live count; opens the background-tasks drawer. */
export function TasksButton({ open, onToggle }: { open: boolean; onToggle: () => void }): React.JSX.Element {
  const s = useTaskSummary()
  const active = s.running + s.waiting
  const tone = s.waiting ? 'wait' : s.failed ? 'err' : active ? 'run' : ''
  return (
    <button
      className={`tasks-btn ${tone}${open ? ' on' : ''}`}
      data-testid="tasks-btn"
      title="Background tasks"
      aria-expanded={open}
      onClick={onToggle}
    >
      Tasks
      {(active > 0 || s.failed > 0) && <span className="tasks-badge" data-testid="tasks-badge">{active > 0 ? active : '!'}</span>}
    </button>
  )
}

interface Props {
  onClose: () => void
  /** Jump to the task's tab (session) or project page (script). */
  onOpenTask: (t: Task) => void
}

const keyOf = (t: Task): string => `${t.id}|${t.since}`

/** One row per running/waiting task, plus finished ones until dismissed. */
export function TasksDrawer({ onClose, onOpenTask }: Props): React.JSX.Element {
  const all = useTasks()
  const side = useShell().sides.drawer
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set())
  const rows = useMemo(
    () => all.filter((t) => isListed(t) && !dismissed.has(keyOf(t))).sort((a, b) => ORDER[a.state] - ORDER[b.state] || b.since - a.since),
    [all, dismissed]
  )

  const stop = (t: Task): void => {
    if (t.kind === 'session') void window.hub.sessions.interrupt(t.id)
    else void window.hub.terminal.kill(t.id)
  }
  const answer = (t: Task, d: 'allow' | 'deny'): void => {
    if (t.permission) void window.hub.sessions.respondPermission(t.id, t.permission.requestId, d)
  }

  return (
    <aside className={`tasks-drawer ${side}`} data-testid="tasks-drawer" aria-label="Background tasks">
      <Splitter size="drawer" axis="x" grow={side === 'right' ? -1 : 1} className={side === 'right' ? 'edge-left' : 'edge-right'} label="Width of the tasks drawer" />
      <div className="tasks-scroll">
      <header className="tasks-head">
        <h2 className="panel-title">Background tasks</h2>
        <button className="icon-btn" aria-label="Close tasks" onClick={onClose}>✕</button>
      </header>
      {rows.length === 0 && <p className="dim">Nothing running. Sessions and scripts show up here while they work.</p>}
      <ul className="tasks-list">
        {rows.map((t) => (
          <li key={t.id} className={`task-row ${t.state}`} data-testid="task-row" data-state={t.state}>
            <button className="task-main" onClick={() => onOpenTask(t)} title="Open">
              <span className="task-top">
                <strong>{t.name}</strong>
                <span className="task-kind dim">{t.kind === 'script' ? 'script' : t.outside ? 'outside session' : 'session'}</span>
                <span className={`task-state ${t.state}`}>{LABEL[t.state]}</span>
              </span>
              <span className="task-summary" data-testid="task-summary">{t.summary || '—'}</span>
              {t.permission && <span className="task-perm dim">{t.permission.label}</span>}
              {t.outside && t.state === 'waiting' && <span className="task-perm dim">Answer it where the session runs.</span>}
            </button>
            <span className="task-actions">
              {t.state === 'waiting' && t.permission && !t.outside && (
                <>
                  <button className="btn small primary" onClick={() => answer(t, 'allow')}>Allow</button>
                  <button className="btn small" onClick={() => answer(t, 'deny')}>Deny</button>
                </>
              )}
              {(t.state === 'running' || t.state === 'waiting') && !t.outside && (
                <button className="btn small" onClick={() => stop(t)}>Stop</button>
              )}
              {(t.state === 'done' || t.state === 'failed') && (
                <button className="icon-btn" aria-label="Dismiss" title="Dismiss" onClick={() => setDismissed(new Set(dismissed).add(keyOf(t)))}>✕</button>
              )}
            </span>
          </li>
        ))}
      </ul>
      </div>
    </aside>
  )
}
