import { useSyncExternalStore } from 'react'

const KEY = 'voice.speakReplies'
const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let speakReplies = read()

/** "Speak replies" is off until the user turns it on; it is remembered across runs. */
export function setSpeakReplies(v: boolean): void {
  speakReplies = v
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    /* storage unavailable: applies for this run only */
  }
  listeners.forEach((l) => l())
}

export const getSpeakReplies = (): boolean => speakReplies

export function useSpeakReplies(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    getSpeakReplies
  )
}
