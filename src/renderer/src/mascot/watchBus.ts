import type { WatchEvent } from '@shared/mascot/ask'

/**
 * In-memory bus between the HUD and the roaming mascot (phase 27). Events carry names and counts only
 * (which page, how many dirty files, the todo text the user just added); nothing is stored or logged.
 */
const WATCH = 'hub:watch'
const GOTO = 'hub:roam-goto'

export function emitWatch(ev: WatchEvent): void {
  window.dispatchEvent(new CustomEvent<WatchEvent>(WATCH, { detail: ev }))
}

export function onWatch(cb: (ev: WatchEvent) => void): () => void {
  const h = (e: Event): void => cb((e as CustomEvent<WatchEvent>).detail)
  window.addEventListener(WATCH, h)
  return () => window.removeEventListener(WATCH, h)
}

/** Ask the mascot to walk to a panel and point at it. */
export function roamGoTo(panel: string): void {
  window.dispatchEvent(new CustomEvent<string>(GOTO, { detail: panel }))
}

export function onRoamGoTo(cb: (panel: string) => void): () => void {
  const h = (e: Event): void => cb((e as CustomEvent<string>).detail)
  window.addEventListener(GOTO, h)
  return () => window.removeEventListener(GOTO, h)
}
