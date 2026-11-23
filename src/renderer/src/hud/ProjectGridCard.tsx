import { useState } from 'react'
import type { Project, SessionIndexEntry } from '@shared/ipc'
import { displayName, emptyOrg } from '@shared/sessionOrg'
import { useRunningScripts } from './termRuns'
import { useProjectTasks } from './tasksStore'

interface Props {
  project: Project
  onPage: () => void
  onPin: (on: boolean) => void
  onHide: (on: boolean) => void
  onRemove: () => void
  onOpen: (resumeSessionId?: string) => void
}

export function ProjectGridCard({ project: p, onPage, onPin, onHide, onRemove, onOpen }: Props): React.JSX.Element {
  const [past, setPast] = useState<SessionIndexEntry[] | null>(null)
  const running = useRunningScripts(p.path)
  const tasks = useProjectTasks(p.path)
  const sess = (st: string): number => tasks.filter((t) => t.kind === 'session' && t.state === st).length
  const cls = ['project-card', p.pinned && 'pinned', p.hidden && 'is-hidden', p.missing && 'missing'].filter(Boolean).join(' ')

  const toggleResume = (): void => {
    if (past) setPast(null)
    else
      void Promise.all([window.hub.sessions.list(p.path), window.hub.sessionOrg.get(p.path).catch(emptyOrg)]).then(
        ([list, org]) => {
          // Same names and pins as the project page's session list; pinned first, then newest.
          const pins = new Set(org.pinned)
          const named = list.map((e) => ({ ...e, title: displayName(e, org) }))
          setPast([...named.filter((e) => pins.has(e.sessionId)), ...named.filter((e) => !pins.has(e.sessionId))])
        }
      )
  }

  return (
    <article className={cls} title={p.path}>
      <header className="project-card-head">
        <h2 className="project-name">
          <button className="link-btn" disabled={p.missing} onClick={onPage} title="Open project page">
            {p.name}
          </button>
        </h2>
        <button
          className={`icon-btn${p.pinned ? ' on' : ''}`}
          aria-label={p.pinned ? 'Unpin' : 'Pin'}
          title={p.pinned ? 'Unpin' : 'Pin to top'}
          onClick={() => onPin(!p.pinned)}
        >
          {p.pinned ? '★' : '☆'}
        </button>
      </header>
      <p className="project-path dim">{p.path}</p>
      <div className="project-tags">
        {p.source === 'manual' && <span className="tag">manual</span>}
        {p.missing && <span className="tag danger">missing</span>}
        {p.hidden && <span className="tag">hidden</span>}
        {sess('waiting') > 0 && <span className="tag waiting" data-testid="card-waiting">⏸ needs you</span>}
        {sess('running') > 0 && <span className="tag running" data-testid="card-session-running">● session working</span>}
        {sess('failed') > 0 && <span className="tag danger">session failed</span>}
        {running > 0 && (<span className="tag running" data-testid="running-scripts">● {running} running</span>)}
      </div>
      {past && (
        <ul className="resume-list">
          {past.length === 0 && <li className="dim">No earlier sessions here.</li>}
          {past.slice(0, 6).map((s) => (
            <li key={s.sessionId}>
              <button className="cmd" onClick={() => onOpen(s.sessionId)}>
                <strong>{s.title}</strong>
                <span className="dim cmd-desc">{new Date(s.lastUsed).toLocaleString()}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <footer className="project-actions">
        <button className="btn primary" disabled={p.missing} onClick={onPage}>
          Open project
        </button>
        <button className="btn small" disabled={p.missing} onClick={() => onOpen()}>
          New session
        </button>
        <button className="btn small" disabled={p.missing} onClick={toggleResume}>
          Resume…
        </button>
        <button className="btn small" onClick={() => onHide(!p.hidden)}>
          {p.hidden ? 'Unhide' : 'Hide'}
        </button>
        {p.source === 'manual' && (
          <button className="btn small" onClick={onRemove}>
            Remove
          </button>
        )}
      </footer>
    </article>
  )
}
