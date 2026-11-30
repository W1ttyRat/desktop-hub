import { useRef, useState } from 'react'
import type { SessionIndexEntry } from '@shared/ipc'
import { displayName, type Container, type OrgAction, type SessionGroup, type SessionOrg } from '@shared/projects/sessionOrg'
import { afterHalf, allowDrop, altArrow, dragEnd, dragStart, refocus } from '../shell/dnd'

interface Props {
  entry: SessionIndexEntry
  org: SessionOrg
  groups: SessionGroup[]
  container: Container
  /** Ids shown in this row's container, in display order (for keyboard steps). */
  shown: string[]
  index: number
  /** False while a search filter is on: flat list, no reorder. */
  reorder: boolean
  apply: (a: OrgAction) => void
  onDropAt: (e: React.DragEvent, container: Container, index: number) => void
  onOpen: (sessionId: string) => void
  /** Shown in search results: which group the session is in. */
  groupLabel?: string
}

/** One past session: open, pin, rename, move to group; drag or Alt+Up/Down to reorder. */
export function SessionRow(p: Props): React.JSX.Element {
  const { entry, org } = p
  const id = entry.sessionId
  const [editing, setEditing] = useState(false)
  /** Set once the edit is saved or cancelled: removing the input fires blur, which must not save again. */
  const finished = useRef(false)
  const name = displayName(entry, org)
  const pinned = org.pinned.includes(id)
  const custom = Boolean(org.names[id])

  const commit = (v: string): void => {
    if (finished.current) return
    finished.current = true
    setEditing(false)
    if (v.trim() !== name) p.apply({ type: 'rename', id, name: v })
    refocus('data-session-id', id)
  }

  return (
    <li
      className={`session-row${pinned ? ' pinned' : ''}`}
      data-testid="session-row"
      data-row-id={id}
      draggable={p.reorder && !editing}
      onDragStart={(e) => dragStart(e, 'session', id)}
      onDragEnd={dragEnd}
      onDragOver={(e) => p.reorder && allowDrop(e, 'session')}
      onDrop={(e) => p.onDropAt(e, p.container, p.index + (afterHalf(e, 'y') ? 1 : 0))}
    >
      {p.reorder && (
        <span className="grip" aria-hidden title="Drag to reorder or move to a group">
          ⋮⋮
        </span>
      )}
      {editing ? (
        <input
          className="search session-rename"
          aria-label="Session name (empty = first prompt)"
          defaultValue={custom ? name : ''}
          placeholder={entry.title}
          autoFocus
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(e.currentTarget.value)
            if (e.key === 'Escape') {
              finished.current = true
              setEditing(false)
              refocus('data-session-id', id)
            }
          }}
        />
      ) : (
        <button
          className="cmd session-open"
          data-session-id={id}
          title={`${entry.firstPrompt ?? entry.title}${p.reorder ? '\nAlt+↑/↓ to reorder' : ''}`}
          onClick={() => p.onOpen(id)}
          onKeyDown={(e) => {
            const d = altArrow(e, 'y')
            if (!d || !p.reorder) return
            e.preventDefault()
            p.apply({ type: 'step', id, dir: d, displayed: p.shown })
            refocus('data-session-id', id)
          }}
        >
          <strong>
            {pinned && <span aria-label="pinned">📌 </span>}
            {name}
          </strong>
          {entry.worktree && <span className="chip mono" data-testid="session-branch">{entry.worktree.branch}</span>}
          <span className="dim cmd-desc">
            {new Date(entry.lastUsed).toLocaleString()}
            {custom && ` · ${entry.title}`}
            {p.groupLabel && ` · in ${p.groupLabel}`}
          </span>
        </button>
      )}
      <div className="session-actions">
        <button
          className={`icon-btn${pinned ? ' on' : ''}`}
          aria-pressed={pinned}
          aria-label={pinned ? `Unpin ${name}` : `Pin ${name}`}
          title={pinned ? 'Unpin' : 'Pin to top'}
          onClick={() => p.apply({ type: 'togglePin', id })}
        >
          📌
        </button>
        <button className="icon-btn" aria-label={`Rename ${name}`} title="Rename" onClick={() => {
            finished.current = false
            setEditing(true)
          }}>
          ✎
        </button>
        {p.groups.length > 0 && (
          <select
            className="search session-group-select"
            aria-label={`Group of ${name}`}
            value={p.container ?? ''}
            onChange={(e) => p.apply({ type: 'move', id, to: e.target.value || null, index: 0, displayed: [] })}
          >
            <option value="">No group</option>
            {p.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </li>
  )
}
