import { Feat } from '../common/Feat'
import { useCallback, useEffect, useRef, useState } from 'react'
import { emitWatch } from '../../mascot/watchBus'
import { addTodo, moveTodo, removeTodo, toggleTodo, type NoteDoc, type TodoItem } from '@shared/projects/notes'
import { notesPrompt, todoPrompt, todosAsMarkdown } from '@shared/projects/notesPrompt'

interface Props {
  /** Project path; `null` = the global scratch list (todos only). */
  path: string | null
  /** Start a Claude session with `draft` prefilled (the parent picks the project for the scratch list). */
  onStart: (draft: string) => void
}

const SAVE_DELAY_MS = 400
const FLASH_MS = 1500

/** Notes + todo editor with autosave to the hub's own store (never the project folder). */
export function NotesTodo({ path, onStart }: Props): React.JSX.Element {
  const [doc, setDoc] = useState<NoteDoc | null>(null)
  const [draft, setDraft] = useState('')
  const [saved, setSaved] = useState(true)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [flash, setFlash] = useState<string | null>(null)
  const pending = useRef<NoteDoc | null>(null)
  const latest = useRef<NoteDoc | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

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
    setPicked(new Set())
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

  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current)
  }, [])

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

  const show = (msg: string): void => {
    setFlash(msg)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(null), FLASH_MS)
  }

  const copy = (text: string): void => {
    if (!text) return
    window.hub.clipboard.writeText(text).then(
      () => show('copied'),
      () => show('copy failed')
    )
  }

  const start = (text: string): void => {
    if (text) onStart(text)
  }

  if (!doc) return <p className="dim">Loading…</p>
  const submit = (): void => {
    update((d) => ({ ...d, todos: addTodo(d.todos, draft, crypto.randomUUID()) }))
    if (path !== null && draft.trim()) emitWatch({ type: 'todo', projectPath: path, text: draft.trim() })
    setDraft('')
  }
  const togglePick = (id: string): void =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  // Doc order, and only items that still exist (one may have been deleted while picked).
  const selected: TodoItem[] = doc.todos.filter((t) => picked.has(t.id))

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
        {flash && (
          <span className="ok save-state" role="status">
            {flash}
          </span>
        )}
      </div>
      {selected.length > 0 && (
        <div className="row todo-selbar" data-testid="todo-selbar">
          <span className="dim">{selected.length} selected</span>
          <button className="btn small primary" onClick={() => start(todoPrompt(selected))}>
            <Feat id="notes-to-claude">Start session</Feat>
          </button>
          <button className="btn small" onClick={() => copy(todosAsMarkdown(selected))}>
            Copy
          </button>
          <button className="btn small" onClick={() => setPicked(new Set())}>
            Clear
          </button>
        </div>
      )}
      <ul className="todo-list">
        {doc.todos.length === 0 && <li className="dim">Nothing to do.</li>}
        {doc.todos.map((t, i) => (
          <li key={t.id} className={`todo${t.done ? ' done' : ''}${picked.has(t.id) ? ' picked' : ''}`}>
            <input
              type="checkbox"
              checked={t.done}
              onChange={() => update((d) => ({ ...d, todos: toggleTodo(d.todos, t.id) }))}
              aria-label={`Done: ${t.text}`}
            />
            <button
              className="todo-text"
              aria-pressed={picked.has(t.id)}
              title="Click to select (for Start session / Copy on several)"
              onClick={() => togglePick(t.id)}
            >
              {t.text}
            </button>
            <button className="btn small" aria-label="Start session from this todo" title="Start session" onClick={() => start(todoPrompt([t]))}>
              ▶
            </button>
            <button className="btn small" aria-label="Copy this todo" title="Copy" onClick={() => copy(todosAsMarkdown([t]))}>
              ⧉
            </button>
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
        <>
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
          <div className="row">
            <button className="btn small" disabled={!doc.notes.trim()} onClick={() => start(notesPrompt(doc.notes))}>
              <Feat id="notes-to-claude">Start session from notes</Feat>
            </button>
            <button className="btn small" disabled={!doc.notes.trim()} onClick={() => copy(doc.notes)}>
              Copy notes
            </button>
          </div>
        </>
      )}
    </div>
  )
}
