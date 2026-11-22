import { useState } from 'react'
import type { Project, SessionIndexEntry } from '@shared/ipc'

interface Props {
  project: Project
  onPin: (on: boolean) => void
  onHide: (on: boolean) => void
  onRemove: () => void
  onOpen: (resumeSessionId?: string) => void
}

export function ProjectGridCard({ project: p, onPin, onHide, onRemove, onOpen }: Props): React.JSX.Element {
  const [past, setPast] = useState<SessionIndexEntry[] | null>(null)
  const cls = ['project-card', p.pinned && 'pinned', p.hidden && 'is-hidden', p.missing && 'missing'].filter(Boolean).join(' ')

  const toggleResume = (): void => {
    if (past) setPast(null)
    else void window.hub.sessions.list(p.path).then(setPast)
  }

  return (
    <article className={cls} title={p.path}>
      <header className="project-card-head">
        <h2 className="project-name">{p.name}</h2>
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
        <button className="btn primary" disabled={p.missing} onClick={() => onOpen()}>
          Open Claude session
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
