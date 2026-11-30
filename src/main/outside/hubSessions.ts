// Remembers which session ids belong to the hub's own tabs, so its own logs and hook events are not shown twice.

import { win32 } from 'node:path'

/** A closed tab's last log lines can still arrive for a moment. */
const LINGER_MS = 30_000

const folderKey = (path: string): string => win32.resolve(path).toLowerCase()

export class HubSessions {
  private tabs = new Map<string, { dir: string; ids: Set<string> }>()
  private closed = new Map<string, number>()

  constructor(private now: () => number = Date.now) {}

  /** `dir` is the folder the tab's Claude works in. */
  open(tabId: string, dir: string): void {
    this.tabs.set(tabId, { dir: folderKey(dir), ids: new Set() })
  }

  add(tabId: string, sessionId: string): void {
    this.tabs.get(tabId)?.ids.add(sessionId)
  }

  close(tabId: string): void {
    for (const id of this.tabs.get(tabId)?.ids ?? []) this.closed.set(id, this.now() + LINGER_MS)
    this.tabs.delete(tabId)
  }

  /**
   * `entrypoint` and `cwd` cover the time before a new tab's session id is known (it arrives with the first prompt):
   * until then, an unknown session the TypeScript SDK writes in that tab's folder is taken to be it.
   */
  owns(sessionId: string, entrypoint = '', cwd = ''): boolean {
    const tabs = [...this.tabs.values()]
    if (tabs.some((t) => t.ids.has(sessionId))) return true
    if ((this.closed.get(sessionId) ?? 0) > this.now()) return true
    return entrypoint === 'sdk-ts' && tabs.some((t) => t.ids.size === 0 && t.dir === folderKey(cwd))
  }
}

export const hubSessions = new HubSessions()
