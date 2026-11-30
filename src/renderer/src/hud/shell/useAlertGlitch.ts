import { useEffect, useRef, useState } from 'react'
import { mascotDirector } from '../../mascot/director'
import { makeAlertGate, newAlertKeys } from './alerts'
import { useTasks } from './tasksStore'

const gate = makeAlertGate()
/** The task list arrives a moment after mount; whatever is already waiting then is not news. */
const SEED_MS = 1500

/**
 * Counter that goes up once per alert glitch: a permission request or a failed task shows up, and the shared
 * ReactionGate (same reaction level as the mascot) allows it. The overlay is keyed by this number.
 */
export function useAlertGlitch(): number {
  const tasks = useTasks()
  const seen = useRef(new Set<string>())
  const since = useRef(Date.now())
  const [n, setN] = useState(0)
  useEffect(() => {
    const fresh = newAlertKeys(seen.current, tasks)
    if (fresh.length === 0) return
    fresh.forEach((k) => seen.current.add(k))
    if (Date.now() - since.current < SEED_MS) return
    gate.level = mascotDirector.level
    if (gate.allow('alert-glitch')) setN((x) => x + 1)
  }, [tasks])
  return n
}
