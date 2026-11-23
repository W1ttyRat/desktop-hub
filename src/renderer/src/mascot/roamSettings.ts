import { AskGate, isChattiness, type Chattiness } from '@shared/ask'

const KEY = 'mascot.chattiness'

export function loadChattiness(): Chattiness {
  try {
    const v = localStorage.getItem(KEY)
    return isChattiness(v) ? v : 'normal'
  } catch {
    return 'normal'
  }
}

/** The one throttle for the roaming mascot's questions; its `level` is also the remark frequency. */
export const askGate = new AskGate()
askGate.level = loadChattiness()

export function saveChattiness(c: Chattiness): void {
  askGate.level = c
  try {
    localStorage.setItem(KEY, c)
  } catch {
    /* applies for this run only */
  }
}
