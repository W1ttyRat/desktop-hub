// Phase 73: unfinished games stay in localStorage, so leaving the page or the app does not lose them.
import { useState } from 'react'

export function useSaved<T>(key: string, read: (raw: unknown) => T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      return read(JSON.parse(localStorage.getItem(key) ?? 'null'))
    } catch {
      return read(null)
    }
  })
  const save = (v: T): void => {
    setValue(v)
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* storage unavailable: the game lasts as long as the page */
    }
  }
  return [value, save]
}
