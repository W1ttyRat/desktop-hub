/** The window's device pixel ratio, live: it changes when a window moves to a monitor with another scale. */
import { useSyncExternalStore } from 'react'

const read = (): number => window.devicePixelRatio || 1

function subscribe(onChange: () => void): () => void {
  let query: MediaQueryList
  const listen = (): void => {
    query = window.matchMedia(`(resolution: ${read()}dppx)`)
    query.addEventListener('change', changed, { once: true })
  }
  const changed = (): void => {
    listen()
    onChange()
  }
  listen()
  return () => query.removeEventListener('change', changed)
}

export const useDpr = (): number => useSyncExternalStore(subscribe, read)
