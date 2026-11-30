// Which monitor the pet belongs on and where it should sit there.
import { screen } from 'electron'
import { settings } from '../../store/settings'
import { clampPetPosition, defaultPetPosition, reanchorPet } from '../petPosition'
import type { PetState, Pt } from './state'

export const primaryArea = (): Electron.Rectangle => screen.getPrimaryDisplay().workArea

/** The preferred monitor's work area, or null when none is set or it is unplugged. */
export const preferredArea = (monitor: number | null): Electron.Rectangle | null =>
  screen.getAllDisplays().find((d) => d.id === monitor)?.workArea ?? null

/** Work areas the pet may move to on its own: the preferred monitor, or all. */
export const homeAreas = (s: PetState): Electron.Rectangle[] => {
  const home = preferredArea(s.options.monitor)
  return home ? [home] : screen.getAllDisplays().map((d) => d.workArea)
}

export const centreIn = (p: Pt, size: number, a: Electron.Rectangle): boolean => {
  const cx = p.x + size / 2
  const cy = p.y + size / 2
  return cx >= a.x && cx < a.x + a.width && cy >= a.y && cy < a.y + a.height
}

/** Where the pet should sit now: saved spot (kept on-screen and on the preferred monitor) or the default corner. */
export function currentPosition(size: number, monitor: number | null): Pt {
  const areas = screen.getAllDisplays().map((d) => d.workArea)
  const saved = settings().get('petPosition')
  const pos = saved ? clampPetPosition(reanchorPet(saved, size), size, areas, primaryArea()) : null
  const home = preferredArea(monitor)
  if (home) return pos && centreIn(pos, size, home) ? pos : defaultPetPosition(home, size)
  return pos ?? defaultPetPosition(primaryArea(), size)
}
