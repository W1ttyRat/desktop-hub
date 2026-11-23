import { useCallback, useEffect, useRef, useState } from 'react'
import { addTodo, moveTodo, removeTodo, toggleTodo, type NoteDoc } from '@shared/notes'

interface Props {
  /** Project path; `null` = the global scratch list (todos only). */
  path: string | null
}

const SAVE_DELAY_MS = 400

/** Notes + todo editor with autosave to the hub's own store (never the project folder). */
export function NotesTodo({ path }: Props): React.JSX.Element {
  const [doc, setDoc] = useState<NoteDoc | null>(null)
  const [draft, setDraft] = useState('')
  const [saved, setSaved] = useState(true)
  const pending = useRef<NoteDoc | null>(null)
  const latest = useRef<NoteDoc | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = useCallback((): void => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const d = pending.current
    pending.current = null
    if (d) void window.hub.notes.set(path, d).then(() => setSaved(pending.current === null))
  }, [path])

  useEffect(() => {
    let live = true
    setDoc(null)
    latest.current = null
    window.hub.notes.get(path).then((d) => {
      if (!live) return
      latest.current = d
      setDoc(d)
    })
    return () => {
      live = false
      flush() // save edits made just before leaving the page / switching project
    }
  }, [path, flush])

  /** Edits apply to the latest doc (not a render snapshot), so two quick edits never clobber each other. */
  const update = (edit: (d: NoteDoc) => NoteDoc): void => {
    if (!latest.current) return
    const next = edit(latest.current)
    latest.current = next
    setDoc(next)
    setSaved(false)
    pending.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_DELAY_MS)
  }

  if (!doc) return <p className="dim">Loading…</p>
  const submit = (): void => {
    update((d) => ({ ...d, todos: addTodo(d.todos, draft, crypto.randomUUID()) }))
    setDraft('')
  }

  return (
    <div className="notes-todo" data-testid={path === null ? 'scratch' : 'notes-todo'}>
      <div className="row">
        <input
          className="composer"
          placeholder={path === null ? 'Quick item…' : 'Add a todo…'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          aria-label="New todo"
        />
        <button className="btn small" onClick={submit} disabled={!draft.trim()}>
          Add
        </button>
        <span className="dim save-state">{saved ? 'saved' : 'saving…'}</span>
      </div>
      <ul className="todo-list">
        {doc.todos.length === 0 && <li className="dim">Nothing to do.</li>}
        {doc.todos.map((t, i) => (
          <li key={t.id} className={t.done ? 'todo done' : 'todo'}>
            <input
              type="checkbox"
              checked={t.done}
              onChange={() => update((d) => ({ ...d, todos: toggleTodo(d.todos, t.id) }))}
              aria-label={`Done: ${t.text}`}
            />
            <span className="todo-text">{t.text}</span>
            <button className="btn small" disabled={i === 0} aria-label="Move up" onClick={() => update((d) => ({ ...d, todos: moveTodo(d.todos, t.id, -1) }))}>
              ↑
            </button>
            <button className="btn small" disabled={i === doc.todos.length - 1} aria-label="Move down" onClick={() => update((d) => ({ ...d, todos: moveTodo(d.todos, t.id, 1) }))}>
              ↓
            </button>
            <button className="btn small" aria-label="Delete" onClick={() => update((d) => ({ ...d, todos: removeTodo(d.todos, t.id) }))}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      {path !== null && (
        <textarea
          className="composer notes-area"
          placeholder="Notes (Markdown text)…"
          value={doc.notes}
          onChange={(e) => {
            const v = e.target.value
            update((d) => ({ ...d, notes: v }))
          }}
          aria-label="Notes"
        />
      )}
    </div>
  )
}
