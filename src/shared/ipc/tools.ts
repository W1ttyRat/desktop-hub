// IPC: Saved command, terminal and browser tab contracts.
import type { BrowserAction, BrowserBounds, BrowserState } from '../tools/browser'
import type { SavedCommand, TermEvent, TermOpenResult, TermRun } from '../tools/terminal'

/** Part of `window.hub`; see HubApi in ./index. */
export interface ToolsApi {
  commands: {
    /** Saved commands of a project (hub userData, never the repo). */
    get(path: string): Promise<SavedCommand[]>
    set(path: string, list: SavedCommand[]): Promise<void>
  }
  terminal: {
    /** Start or re-attach: `commandId` null = the project's shell, else run that saved command. */
    open(path: string, commandId: string | null, cols: number, rows: number): Promise<TermOpenResult>
    /** Output so far of a run, or null if it never started. */
    peek(id: string): Promise<TermOpenResult | null>
    runs(): Promise<TermRun[]>
    write(id: string, data: string): void
    resize(id: string, cols: number, rows: number): void
    kill(id: string): Promise<void>
    onEvent(cb: (e: TermEvent) => void): () => void
  }
  browser: {
    /** Create (or re-attach) the browser tab `id`; optional first address. */
    open(id: string, url?: string): Promise<BrowserState>
    /** Where the tab's page area is, in window coordinates; null hides the view. */
    setBounds(id: string, bounds: BrowserBounds | null): void
    nav(id: string, action: BrowserAction): Promise<void>
    go(id: string, url: string): Promise<void>
    openExternal(id: string): Promise<void>
    close(id: string): Promise<void>
    onState(cb: (s: BrowserState) => void): () => void
  }
}

export const toolsChannels = {
  commandsGet: 'commands:get',
  commandsSet: 'commands:set',
  termOpen: 'term:open',
  termPeek: 'term:peek',
  termRuns: 'term:runs',
  termWrite: 'term:write',
  termResize: 'term:resize',
  termKill: 'term:kill',
  termEvent: 'term:event',
  browserOpen: 'browser:open',
  browserBounds: 'browser:bounds',
  browserNav: 'browser:nav',
  browserGo: 'browser:go',
  browserExternal: 'browser:external',
  browserClose: 'browser:close',
  browserState: 'browser:state'
} as const
