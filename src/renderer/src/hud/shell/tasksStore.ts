import { useMemo, useSyncExternalStore } from 'react'
import { isListed, pathKey, summarize, type Task, type TaskSummary } from '@shared/notifications/tasks'

/** Module-level mirror of main's task list: title bar, tabs, cards and the drawer share one subscription. */
let tasks: readonly Task[] = []
const listeners = new Set<() => void>()
let started = false

function set(next: Task[]): void {
  tasks = next
  listeners.forEach((l) => l())
}

function start(): void {
  if (started) return
  started = true
  window.hub.tasks.onChange(set)
  void window.hub.tasks.list().then((list) => {
    // A change event may have beaten the first reply; only fill in if nothing arrived yet.
    if (tasks.length === 0) set(list)
  })
}

function subscribe(cb: () => void): () => void {
  start()
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useTasks(): readonly Task[] {
  return useSyncExternalStore(subscribe, () => tasks)
}

export function useTaskSummary(): TaskSummary {
  const all = useTasks()
  return useMemo(() => summarize(all), [all])
}

/** Task state of one Claude tab (for the tab dot). */
export function useTabTask(tabId: string): Task | undefined {
  return useTasks().find((t) => t.id === tabId)
}

/** Listed tasks of one project (sessions + scripts), for the project card. */
export function useProjectTasks(path: string): Task[] {
  const all = useTasks()
  return useMemo(() => all.filter((t) => isListed(t) && pathKey(t.path) === pathKey(path)), [all, path])
}
