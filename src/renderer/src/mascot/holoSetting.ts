/**
 * The hologram backdrop (particles, projector rings, scanlines, scan sweep) around the character. Off by default: the
 * character alone is drawn. Stored in localStorage, shared by the HUD and pet windows (same pattern as `artStyle.ts`).
 */
const KEY = 'mascot.hologram'

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let current = read()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  const next = read()
  if (next === current) return
  current = next
  emit()
})

export const getHologram = (): boolean => current

export function setHologram(on: boolean): void {
  current = on
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    /* applies for this run only */
  }
  emit()
}

export function subscribeHologram(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
