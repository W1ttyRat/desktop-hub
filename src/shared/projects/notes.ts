/** Per-project (or global scratch) notes + todo. Shared by main (validation) and renderer (edits). */
export interface TodoItem {
  id: string
  text: string
  done: boolean
}

export interface NoteDoc {
  notes: string
  todos: TodoItem[]
}

export const EMPTY_DOC: NoteDoc = { notes: '', todos: [] }
export const MAX_NOTES_CHARS = 200_000
export const MAX_TODOS = 500

/** Coerces untrusted/corrupt input to a valid doc (drops bad items, clamps sizes). */
export function sanitizeDoc(v: unknown): NoteDoc {
  if (typeof v !== 'object' || v === null) return { notes: '', todos: [] }
  const o = v as Record<string, unknown>
  const notes = typeof o.notes === 'string' ? o.notes.slice(0, MAX_NOTES_CHARS) : ''
  const todos: TodoItem[] = []
  if (Array.isArray(o.todos)) {
    for (const t of o.todos) {
      if (todos.length >= MAX_TODOS) break
      if (typeof t !== 'object' || t === null) continue
      const r = t as Record<string, unknown>
      if (typeof r.id !== 'string' || typeof r.text !== 'string') continue
      todos.push({ id: r.id.slice(0, 64), text: r.text.slice(0, 2000), done: r.done === true })
    }
  }
  return { notes, todos }
}

export const addTodo = (todos: TodoItem[], text: string, id: string): TodoItem[] => {
  const t = text.trim()
  return t ? [...todos, { id, text: t, done: false }] : todos
}
export const toggleTodo = (todos: TodoItem[], id: string): TodoItem[] =>
  todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
export const removeTodo = (todos: TodoItem[], id: string): TodoItem[] => todos.filter((t) => t.id !== id)
/** Moves an item one step up (-1) or down (+1); no-op at the ends. */
export function moveTodo(todos: TodoItem[], id: string, dir: -1 | 1): TodoItem[] {
  const i = todos.findIndex((t) => t.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= todos.length) return todos
  const next = todos.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}
