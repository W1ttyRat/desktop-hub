import { useEffect, useSyncExternalStore } from 'react'
import { initialMascot, reduceMascot, type MascotAction, type MascotInputs } from '@shared/mascot/mascot'

/** Holds the mascot inputs. Any renderer (canvas now, Rive later) subscribes to the same thing. */
export class MascotController {
  private inputs: MascotInputs = initialMascot
  private listeners = new Set<() => void>()
  /** True while real audio (phase 10 visemes) drives the mouth: the random wobble must stay off. */
  externalVisemes = false
  /** True once this controller mirrors another window's inputs (the pet): it never invents mouth shapes itself. */
  mirrored = false

  getInputs = (): MascotInputs => this.inputs

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Replace all inputs at once (the pet window mirrors the HUD's controller this way). */
  set = (inputs: MascotInputs): void => {
    this.mirrored = true
    this.inputs = inputs
    this.listeners.forEach((l) => l())
  }

  dispatch = (a: MascotAction): void => {
    const next = reduceMascot(this.inputs, a)
    if (next === this.inputs) return
    this.inputs = next
    this.listeners.forEach((l) => l())
  }
}

/** One controller shared by the HUD; later phases feed it from the session bus. */
export const mascotController = new MascotController()

export function useMascotInputs(c: MascotController = mascotController): MascotInputs {
  return useSyncExternalStore(c.subscribe, c.getInputs)
}

/** While talking with no real audio yet, wobble the mouth so the state is visible. */
export function useFakeVisemes(c: MascotController = mascotController): void {
  const talking = useMascotInputs(c).isTalking
  useEffect(() => {
    if (!talking) return
    const id = window.setInterval(() => {
      if (c.externalVisemes || c.mirrored) return
      c.dispatch({ type: 'viseme', index: Math.floor(Math.random() * 8) })
    }, 110)
    return () => window.clearInterval(id)
  }, [talking, c])
}
