// Text builders for "Start session" / "Copy" on notes and todos (phase 19). Pure, shared, unit-tested.
import type { TodoItem } from './notes'

/** Max chars copied or prefilled; the clipboard IPC rejects more. */
export const MAX_CLIP_CHARS = 200_000

/** Todos as a Markdown checklist, keeping their done state. */
export function todosAsMarkdown(todos: Pick<TodoItem, 'text' | 'done'>[]): string {
  return todos.map((t) => `- [${t.done ? 'x' : ' '}] ${t.text.replace(/\s*\n\s*/g, ' ').trim()}`).join('\n')
}

/** First prompt for a session started from one or more todos. */
export function todoPrompt(todos: Pick<TodoItem, 'text' | 'done'>[]): string {
  const open = todos.filter((t) => t.text.trim())
  if (open.length === 0) return ''
  if (open.length === 1) return `Please work on this todo:\n\n${open[0].text.trim()}`
  return `Please work on these todos:\n\n${todosAsMarkdown(open)}`
}

/** First prompt for a session started from the project notes. */
export function notesPrompt(notes: string): string {
  const n = notes.trim()
  return n ? `Here are my notes for this project:\n\n${n}\n\n` : ''
}
