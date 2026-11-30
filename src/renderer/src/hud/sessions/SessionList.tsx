import { useEffect, useMemo, useRef, useState } from 'react'
import type { SessionIndexEntry } from '@shared/ipc'
import {
  arrangeSessions,
  containerOf,
  emptyOrg,
  reduceOrg,
  searchSessions,
  type Container,
  type OrgAction,
  type SessionOrg
} from '@shared/projects/sessionOrg'
import { Splitter } from '../shell/Splitter'
import { SessionRow } from './SessionRow'
import { SessionGroupHeader } from './SessionGroupHeader'
import { allowDrop, dragEnd, dragging } from '../shell/dnd'

interface Props {
  path: string
  /** Index entries for this project; null = loading. */
  past: SessionIndexEntry[] | null
  onOpen: (sessionId: string) => void
  /** Fires with the loaded / changed org (the page shows custom names elsewhere too). */
  onOrg?: (org: SessionOrg) => void
}

/** Past sessions of one project: search, rename, pin, groups, drag and drop + keyboard reorder. */
export function SessionList({ path, past, onOpen, onOrg }: Props): React.JSX.Element {
  const [org, setOrg] = useState<SessionOrg | null>(null)
  const latest = useRef<SessionOrg | null>(null)
  const [query, setQuery] = useState('')
  const [newGroup, setNewGroup] = useState('')

  useEffect(() => {
    let live = true
    setOrg(null)
    latest.current = null
    window.hub.sessionOrg
      .get(path)
      .catch(() => emptyOrg())
      .then((o) => {
        if (!live) return
        latest.current = o
        setOrg(o)
        onOrg?.(o)
      })
    return () => {
      live = false
    }
  }, [path])

  /** Applies to the latest org (not a render snapshot) and saves the whole doc. */
  const apply = (a: OrgAction): void => {
    if (!latest.current) return
    const next = reduceOrg(latest.current, a)
    if (next === latest.current) return
    latest.current = next
    setOrg(next)
    onOrg?.(next)
    void window.hub.sessionOrg.set(path, next)
  }

  const arranged = useMemo(() => (org && past ? arrangeSessions(past, org) : null), [org, past])
  const matches = useMemo(
    () => (org && past && query.trim() ? searchSessions(past, org, query) : null),
    [org, past, query]
  )

  if (past === null || org === null || arranged === null) return <p className="dim">Loading…</p>
  if (past.length === 0) return <p className="dim">No earlier sessions here.</p>

  const shownIn = (c: Container): string[] =>
    (c === null ? arranged.loose : (arranged.groups.find((g) => g.group.id === c)?.entries ?? [])).map(
      (e) => e.sessionId
    )

  const onDropAt = (e: React.DragEvent, to: Container, index: number): void => {
    const id = dragging('session')
    if (!id) return
    e.preventDefault()
    e.stopPropagation()
    apply({ type: 'move', id, to, index, displayed: shownIn(to) })
    dragEnd()
  }

  const rowProps = { org, groups: org.groups, apply, onDropAt, onOpen }

  const list = (c: Container, entries: SessionIndexEntry[]): React.JSX.Element => (
    <ul
      className="resume-list session-list"
      data-container={c ?? 'loose'}
      onDragOver={(e) => allowDrop(e, 'session')}
      onDrop={(e) => onDropAt(e, c, entries.length)}
    >
      {entries.length === 0 && <li className="dim drop-hint">Drop sessions here</li>}
      {entries.map((entry, i) => (
        <SessionRow
          key={entry.sessionId}
          {...rowProps}
          entry={entry}
          container={c}
          shown={entries.map((x) => x.sessionId)}
          index={i}
          reorder
        />
      ))}
    </ul>
  )

  const addGroup = (): void => {
    if (!newGroup.trim()) return
    apply({ type: 'addGroup', groupId: crypto.randomUUID(), name: newGroup })
    setNewGroup('')
  }

  return (
    <div className="session-org">
      <div className="row">
        <input
          className="search"
          type="search"
          aria-label="Search sessions"
          placeholder="Search by name or first prompt…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <input
          className="search"
          aria-label="New group name"
          placeholder="New group…"
          value={newGroup}
          onChange={(e) => setNewGroup(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addGroup()}
        />
        <button className="btn small" disabled={!newGroup.trim()} onClick={addGroup}>
          Add group
        </button>
      </div>

      {matches !== null ? (
        <ul className="resume-list session-list" data-container="search">
          {matches.length === 0 && <li className="dim">No session matches “{query.trim()}”.</li>}
          {matches.map((entry, i) => {
            const c = containerOf(org, entry.sessionId)
            return (
              <SessionRow
                key={entry.sessionId}
                {...rowProps}
                entry={entry}
                container={c}
                shown={[]}
                index={i}
                reorder={false}
                groupLabel={org.groups.find((g) => g.id === c)?.name}
              />
            )
          })}
        </ul>
      ) : (
        <>
          {arranged.groups.map(({ group, entries }, gi) => (
            <section key={group.id} className="session-group" data-group-id={group.id}>
              <SessionGroupHeader
                group={group}
                index={gi}
                groupIds={org.groups.map((g) => g.id)}
                count={entries.length}
                apply={apply}
                onSessionDrop={(e) => onDropAt(e, group.id, entries.length)}
              />
              {!group.collapsed && list(group.id, entries)}
            </section>
          ))}
          {org.groups.length > 0 && <h3 className="session-group-title dim">Ungrouped</h3>}
          {list(null, arranged.loose)}
        </>
      )}
      <Splitter size="sessionList" axis="y" limit label="Height of the session lists" />
      <p className="dim small-print">Drag rows, groups and tabs to reorder; or focus one and press Alt+arrows.</p>
    </div>
  )
}
