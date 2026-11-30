// Remembers which session ids belong to the hub's own tabs, so its own logs and hook events are not shown twice.

/** A closed tab's last log lines can still arrive for a moment. */
const LINGER_MS = 30_000

export class HubSessions {
  private tabs = new Map<string, Set<string>>()
  private closed = new Map<string, number>()

  constructor(private now: () => number = Date.now) {}

  open(tabId: string): void {
    this.tabs.set(tabId, new Set())
  }

  add(tabId: string, sessionId: string): void {
    this.tabs.get(tabId)?.add(sessionId)
  }

  close(tabId: string): void {
    for (const id of this.tabs.get(tabId) ?? []) this.closed.set(id, this.now() + LINGER_MS)
    this.tabs.delete(tabId)
  }

  /**
   * `entrypoint` covers the moment before a new tab's session id is known: while such a tab exists, an unknown
   * session written by the TypeScript SDK is taken to be it.
   */
  owns(sessionId: string, entrypoint = ''): boolean {
    const ids = [...this.tabs.values()]
    if (ids.some((s) => s.has(sessionId))) return true
    if ((this.closed.get(sessionId) ?? 0) > this.now()) return true
    return entrypoint === 'sdk-ts' && ids.some((s) => s.size === 0)
  }
}

export const hubSessions = new HubSessions()
