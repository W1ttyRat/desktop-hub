import { DEFAULT_ART_STYLE, isArtStyle, type ArtStyle } from '@shared/sprites'

/**
 * Phase 33: the sprite art style (Smooth / Pixel). Stored in localStorage, which the HUD and pet windows share;
 * the `storage` event carries a change to the other window (same pattern as `characters.ts`).
 */
const KEY = 'mascot.artStyle'

function read(): ArtStyle {
  try {
    const v = localStorage.getItem(KEY)
    return isArtStyle(v) ? v : DEFAULT_ART_STYLE
  } catch {
    return DEFAULT_ART_STYLE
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

export const getArtStyle = (): ArtStyle => current

export function setArtStyle(s: ArtStyle): void {
  current = s
  try {
    localStorage.setItem(KEY, s)
  } catch {
    /* applies for this run only */
  }
  emit()
}

export function subscribeArtStyle(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
