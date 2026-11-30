import { isPackId } from '@shared/packs/manifest'
import { packById, packsLoaded, subscribePacks } from './packs'
import { DEFAULT_CHARACTER, isMascotCharacter, type MascotCharacter } from './pictureLayout'

/**
 * Which mascot character is shown (HUD, roaming layer and pet window). Stored in localStorage, which the HUD and pet
 * windows share; the `storage` event carries a change to the other window.
 */
const KEY = 'mascot.character'

function read(): MascotCharacter {
  try {
    const v = localStorage.getItem(KEY)
    return isMascotCharacter(v) ? v : DEFAULT_CHARACTER
  } catch {
    return DEFAULT_CHARACTER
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

export function getCharacter(): MascotCharacter {
  return current
}

export function setCharacter(c: MascotCharacter): void {
  current = c
  try {
    localStorage.setItem(KEY, c)
  } catch {
    /* applies for this run only */
  }
  emit()
}

// A pack that is gone leaves the default character.
subscribePacks(() => {
  if (packsLoaded() && isPackId(current) && !packById(current)) setCharacter(DEFAULT_CHARACTER)
})

export function subscribeCharacter(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
