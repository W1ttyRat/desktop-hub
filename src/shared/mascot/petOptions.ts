/** Phase 58: desktop pet window options. Pure; the HUD saves them, main applies them. */

export const OPACITY = { min: 30, max: 100, step: 5 } as const

export interface PetOptions {
  /** Percent. */
  opacity: number
  /** Stays where it is: no drag, stroll or perch. */
  locked: boolean
  /** Electron display id where the pet appears, strolls and perches; null = any monitor. */
  monitor: number | null
  stroll: boolean
  /** Perching needs this: a window below others could not sit on their edges. */
  onTop: boolean
}

export const DEFAULT_PET_OPTIONS: PetOptions = { opacity: 100, locked: false, monitor: null, stroll: true, onTop: true }

export function sanitizePetOptions(raw: unknown): PetOptions {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof PetOptions, unknown>>
  const op = typeof r.opacity === 'number' && Number.isFinite(r.opacity) ? r.opacity : OPACITY.max
  return {
    opacity: Math.min(OPACITY.max, Math.max(OPACITY.min, Math.round(op))),
    locked: r.locked === true,
    monitor: typeof r.monitor === 'number' && Number.isFinite(r.monitor) ? r.monitor : null,
    stroll: r.stroll !== false,
    onTop: r.onTop !== false
  }
}

export interface PetDisplay {
  id: number
  label: string
}
