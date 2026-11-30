import { useRef, useState } from 'react'
import type { OrgAction, SessionGroup } from '@shared/projects/sessionOrg'
import { afterHalf, allowDrop, altArrow, dragEnd, dragStart, dragging, refocus } from '../shell/dnd'

interface Props {
  group: SessionGroup
  index: number
  /** Every group id in display order (to place a dragged group). */
  groupIds: string[]
  count: number
  apply: (a: OrgAction) => void
  /** A session was dropped on the header: append it to this group. */
  onSessionDrop: (e: React.DragEvent) => void
}

/** Collapsible group header: drag or Alt+Up/Down to reorder groups; sessions can be dropped on it. */
export function SessionGroupHeader({ group, index, groupIds, count, apply, onSessionDrop }: Props): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  /** Set once the edit is saved or cancelled: removing the input fires blur, which must not save again. */
  const finished = useRef(false)

  const onDrop = (e: React.DragEvent): void => {
    if (dragging('session')) return onSessionDrop(e)
    const id = dragging('group')
    if (!id) return
    e.preventDefault()
    // `at` is a slot in the list as shown; moveGroup indexes the list without the dragged group.
    const at = index + (afterHalf(e, 'y') ? 1 : 0)
    const from = groupIds.indexOf(id)
    apply({ type: 'moveGroup', groupId: id, index: from < at ? at - 1 : at })
    dragEnd()
  }

  const commit = (v: string): void => {
    if (finished.current) return
    finished.current = true
    setEditing(false)
    apply({ type: 'renameGroup', groupId: group.id, name: v })
    refocus('data-group-toggle', group.id)
  }

  return (
    <div
      className="session-group-head"
      draggable={!editing}
      onDragStart={(e) => dragStart(e, 'group', group.id)}
      onDragEnd={dragEnd}
      onDragOver={(e) => allowDrop(e, 'group', 'session')}
      onDrop={onDrop}
    >
      <span className="grip" aria-hidden>
        ⋮⋮
      </span>
      {editing ? (
        <input
          className="search"
          aria-label="Group name"
          defaultValue={group.name}
          autoFocus
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(e.currentTarget.value)
            if (e.key === 'Escape') {
              finished.current = true
              setEditing(false)
            }
          }}
        />
      ) : (
        <button
          className="session-group-toggle"
          data-group-toggle={group.id}
          aria-expanded={!group.collapsed}
          title="Click to collapse/expand; Alt+↑/↓ to reorder groups"
          onClick={() => apply({ type: 'toggleCollapse', groupId: group.id })}
          onKeyDown={(e) => {
            const d = altArrow(e, 'y')
            if (!d) return
            e.preventDefault()
            apply({ type: 'moveGroup', groupId: group.id, index: index + d })
            refocus('data-group-toggle', group.id)
          }}
        >
          {group.collapsed ? '▸' : '▾'} {group.name} <span className="dim">({count})</span>
        </button>
      )}
      <button className="icon-btn" aria-label={`Rename group ${group.name}`} title="Rename" onClick={() => {
          finished.current = false
          setEditing(true)
        }}>
        ✎
      </button>
      <button
        className="icon-btn"
        aria-label={`Delete group ${group.name}`}
        title="Delete group (sessions stay, ungrouped)"
        onClick={() => apply({ type: 'removeGroup', groupId: group.id })}
      >
        ✕
      </button>
    </div>
  )
}
