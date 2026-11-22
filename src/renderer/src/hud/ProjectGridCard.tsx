import type { Project } from '@shared/ipc'

interface Props {
  project: Project
  onPin: (on: boolean) => void
  onHide: (on: boolean) => void
  onRemove: () => void
}

export function ProjectGridCard({ project: p, onPin, onHide, onRemove }: Props): React.JSX.Element {
  const cls = ['project-card', p.pinned && 'pinned', p.hidden && 'is-hidden', p.missing && 'missing'].filter(Boolean).join(' ')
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
      <footer className="project-actions">
        <button className="btn primary" disabled title="Claude sessions arrive in phase 3">
          Open Claude session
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
