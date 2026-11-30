// Shared setup for the mascot director tests: a director on a fake clock.
import type { SessionEvent, SessionEventBody } from '@shared/ipc'
import { MascotController } from './MascotController'
import { MascotDirector } from './director'

export const clock = { time: 0, hour: 12 }
export let c: MascotController
export let d: MascotDirector

export const ev = (e: SessionEventBody & { tabId?: string }): SessionEvent => ({ tabId: 'a', ...e })

export const advance = (ms: number): void => {
  clock.time += ms
  d.tick()
}

export function setup(): void {
  clock.time = 1_000_000
  clock.hour = 12
  c = new MascotController()
  d = new MascotDirector(c, () => clock.time, () => 0.9, () => clock.hour)
  d.tick()
}
