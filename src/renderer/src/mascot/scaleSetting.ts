import { sanitizeSizes, type MascotSizes } from '@shared/mascot/rig'
import { mascotController } from './MascotController'

const KEY = 'mascot.sizes'
/** Pre-phase-58: one preset name for all places. Read until sizes are saved. */
const OLD_KEY = 'mascot.scale'

export function loadSizes(): MascotSizes {
  try {
    const v = localStorage.getItem(KEY)
    return sanitizeSizes(v ? JSON.parse(v) : localStorage.getItem(OLD_KEY))
  } catch {
    return sanitizeSizes(null)
  }
}

/** Applies the sizes to the shared controller (HUD panel, roaming layer and, mirrored, the pet) and remembers them. */
export function applySizes(sizes: MascotSizes, persist = true): void {
  mascotController.dispatch({ type: 'sizes', sizes })
  if (!persist) return
  try {
    localStorage.setItem(KEY, JSON.stringify(mascotController.getInputs().sizes))
  } catch {
    /* applies for this run only */
  }
}
