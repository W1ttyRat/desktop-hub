import { useSyncExternalStore } from 'react'
import { runningCount, type TermRun } from '@shared/tools/terminal'

/** Module-level mirror of main's pty states, so project cards and panels share one subscription. */
let runs: ReadonlyMap<string, TermRun> = new Map()
const listeners = new Set<() => void>()
let started = false

function set(next: Map<string, TermRun>): void {
  runs = next
  listeners.forEach((l) => l())
}

function start(): void {
  if (started) return
  started = true
  window.hub.terminal.onEvent((e) => {
    if (e.kind === 'state') set(new Map(runs).set(e.run.id, e.run))
  })
  void window.hub.terminal.runs().then((list) => set(new Map([...list.map((r): [string, TermRun] => [r.id, r]), ...runs])))
}

function subscribe(cb: () => void): () => void {
  start()
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useTermRuns(): ReadonlyMap<string, TermRun> {
  return useSyncExternalStore(subscribe, () => runs)
}

/** Number of saved scripts currently running for a project (for the project card). */
export function useRunningScripts(path: string): number {
  return runningCount(useTermRuns().values(), path)
}
