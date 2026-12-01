import { PRESETS } from '@shared/projects/permissionPresets'
import type { ChatState } from '../chat/chatState'
import type { Sessions } from '../sessions/useSessions'
import { useTabTask } from './tasksStore'
import type { BrowserTabs } from './useBrowserTabs'
import { afterHalf, allowDrop, altArrow, dragEnd, dragStart, dragging, refocus } from './dnd'

const DOT: Record<string, string> = { running: 'run', starting: 'run', error: 'err', closed: 'err', idle: '' }
const TASK_DOT: Record<string, string> = { waiting: 'wait', failed: 'err', done: 'ok' }

/** Tab status dot: the aggregated task state (waiting / failed / done) wins over the raw session status. */
function TabDot({ tabId, status }: { tabId: string; status: string }): React.JSX.Element {
  const task = useTabTask(tabId)
  const cls = (task && TASK_DOT[task.state]) || DOT[status] || ''
  return <span className={`dot ${cls}`} data-testid="tab-dot" data-state={task?.state ?? status} aria-hidden />
}

/** Session tabs. Reorder by dragging or with Alt+Left/Right on a focused tab. */
export function Tabs({ s, b, onHome, onNew }: { s: Sessions; b: BrowserTabs; onHome: () => void; onNew: () => void }): React.JSX.Element {
  const onDrop = (e: React.DragEvent, index: number): void => {
    const id = dragging('tab')
    if (!id) return
    e.preventDefault()
    const from = s.tabs.findIndex((t) => t.tabId === id)
    const at = index + (afterHalf(e, 'x') ? 1 : 0)
    s.move(id, from < at ? at - 1 : at)
    dragEnd()
  }

  return (
    <nav className="tabs" aria-label="Sessions">
      <button className={`tab${s.active === null && b.active === null ? ' active' : ''}`} onClick={() => {
          s.setActive(null)
          b.setActive(null)
          onHome()
        }}>
        Home
      </button>
      {s.tabs.map((t, i) => {
        const chat: ChatState | undefined = s.chats[t.tabId]
        return (
          <div
            key={t.tabId}
            className={`tab${s.active === t.tabId ? ' active' : ''}`}
            title={`${t.worktree?.path ?? t.path}\nDrag or Alt+←/→ to reorder`}
            draggable
            data-testid="session-tab"
            onDragStart={(e) => dragStart(e, 'tab', t.tabId)}
            onDragEnd={dragEnd}
            onDragOver={(e) => allowDrop(e, 'tab')}
            onDrop={(e) => onDrop(e, i)}
          >
            <button
              className="tab-main"
              data-tab-id={t.tabId}
              onClick={() => s.setActive(t.tabId)}
              onKeyDown={(e) => {
                const d = altArrow(e, 'x')
                if (!d) return
                e.preventDefault()
                s.move(t.tabId, i + d)
                refocus('data-tab-id', t.tabId)
              }}
            >
              <TabDot tabId={t.tabId} status={chat?.status ?? 'starting'} />
              {t.name}
              {chat?.preset && (
                <span className="chip" data-testid="tab-preset">
                  {chat.preset.custom ? 'Custom' : PRESETS[chat.preset.id].label}
                </span>
              )}
              {t.worktree && <span className="chip mono" data-testid="tab-branch">{t.worktree.branch}</span>}
            </button>
            <button className="tab-x" aria-label={`Close ${t.name}`} onClick={() => s.close(t.tabId)}>
              ✕
            </button>
          </div>
        )
      })}
      {b.tabs.map((t) => (
        <div key={t.id} className={`tab${b.active === t.id ? ' active' : ''}`} data-testid="browser-tab-btn" title={t.title}>
          <button
            className="tab-main"
            onClick={() => {
              s.setActive(null)
              b.setActive(t.id)
            }}
          >
            <span className="tab-kind" aria-hidden>
              ◎
            </span>
            {t.title.length > 24 ? `${t.title.slice(0, 23)}…` : t.title}
          </button>
          <button className="tab-x" aria-label={`Close ${t.title}`} onClick={() => b.close(t.id)}>
            ✕
          </button>
        </div>
      ))}
      <button className="tab tab-new" aria-label="New session" title="New session (Ctrl+N)" onClick={onNew}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M6 1v10M1 6h10" />
        </svg>
      </button>
    </nav>
  )
}
