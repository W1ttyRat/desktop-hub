// Native HTML5 drag and drop helpers (no library). The dragged item lives in module state, not only in
// dataTransfer: dataTransfer is unreadable during dragover, and this also keeps synthetic drags testable.

export type DragKind = 'tab' | 'session' | 'group' | 'project' | 'nav'

let current: { kind: DragKind; id: string } | null = null

export function dragStart(e: React.DragEvent, kind: DragKind, id: string): void {
  current = { kind, id }
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', id)
}

export function dragEnd(): void {
  current = null
}

/** The id being dragged if it is of `kind`. */
export function dragging(kind: DragKind): string | null {
  return current?.kind === kind ? current.id : null
}

/** Call from onDragOver: accepts the drop (required, or `drop` never fires) when a `kind` item is dragged. */
export function allowDrop(e: React.DragEvent, ...kinds: DragKind[]): boolean {
  if (!current || !kinds.includes(current.kind)) return false
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
  return true
}

/** True when the pointer is in the second half of the target (drop after it). */
export function afterHalf(e: React.DragEvent, axis: 'x' | 'y'): boolean {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  return axis === 'x' ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2
}

/** After a keyboard reorder React moves the node and Chromium drops focus; put it back. */
export function refocus(attr: string, id: string): void {
  // A macrotask (not rAF): runs after React's commit and also while the window is occluded.
  setTimeout(() => document.querySelector<HTMLElement>(`[${attr}="${CSS.escape(id)}"]`)?.focus(), 0)
}

/** Alt+ArrowUp/Left = -1, Alt+ArrowDown/Right = +1, else 0. */
export function altArrow(e: React.KeyboardEvent, axis: 'x' | 'y'): -1 | 0 | 1 {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return 0
  const [back, fwd] = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
  return e.key === back ? -1 : e.key === fwd ? 1 : 0
}
