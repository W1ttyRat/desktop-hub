import type { ChatState } from './chatState'
import type { Sessions } from './useSessions'
import { useTabTask } from './tasksStore'

const DOT: Record<string, string> = { running: 'run', starting: 'run', error: 'err', closed: 'err', idle: '' }
const TASK_DOT: Record<string, string> = { waiting: 'wait', failed: 'err', done: 'ok' }

/** Tab status dot: the aggregated task state (waiting / failed / done) wins over the raw session status. */
function TabDot({ tabId, status }: { tabId: string; status: string }): React.JSX.Element {
  const task = useTabTask(tabId)
  const cls = (task && TASK_DOT[task.state]) || DOT[status] || ''
  return <span className={`dot ${cls}`} data-testid="tab-dot" data-state={task?.state ?? status} aria-hidden />
}

export function Tabs({ s, onHome }: { s: Sessions; onHome: () => void }): React.JSX.Element {
  return (
    <nav className="tabs" aria-label="Sessions">
      <button className={`tab${s.active === null ? ' active' : ''}`} onClick={() => {
          s.setActive(null)
          onHome()
        }}>
        Home
      </button>
      {s.tabs.map((t) => {
        const chat: ChatState | undefined = s.chats[t.tabId]
        return (
          <div key={t.tabId} className={`tab${s.active === t.tabId ? ' active' : ''}`} title={t.path}>
            <button className="tab-main" onClick={() => s.setActive(t.tabId)}>
              <TabDot tabId={t.tabId} status={chat?.status ?? 'starting'} />
              {t.name}
            </button>
            <button className="tab-x" aria-label={`Close ${t.name}`} onClick={() => s.close(t.tabId)}>
              ✕
            </button>
          </div>
        )
      })}
    </nav>
  )
}
