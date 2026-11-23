import type { ChatState } from './chatState'
import type { Sessions } from './useSessions'

const DOT: Record<string, string> = { running: 'run', starting: 'run', error: 'err', closed: 'err', idle: '' }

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
              <span className={`dot ${DOT[chat?.status ?? 'starting'] ?? ''}`} aria-hidden />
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
