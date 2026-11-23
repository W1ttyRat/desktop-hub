import { isMascotScale, type MascotScale } from '@shared/rig'
import { mascotController } from './MascotController'

const KEY = 'mascot.scale'

export function loadScale(): MascotScale {
  try {
    const v = localStorage.getItem(KEY)
    return isMascotScale(v) ? v : 'medium'
  } catch {
    return 'medium'
  }
}

/** Applies the size to the shared controller (the HUD panel, the roaming layer and, mirrored, the pet) and remembers it. */
export function applyScale(scale: MascotScale, persist = true): void {
  mascotController.dispatch({ type: 'scale', scale })
  if (!persist) return
  try {
    localStorage.setItem(KEY, scale)
  } catch {
    /* applies for this run only */
  }
}
