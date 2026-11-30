import Store from 'electron-store'
import { pathKey } from '../projects/scanner'
import { sanitizeCommands, type SavedCommand } from '@shared/tools/terminal'

export interface CommandsStore {
  get(path: string): SavedCommand[]
  set(path: string, list: unknown): void
}

export interface CommandsKv {
  get(): Record<string, SavedCommand[]>
  set(v: Record<string, SavedCommand[]>): void
}

export function createCommandsStoreOn(kv: CommandsKv): CommandsStore {
  return {
    get: (p) => sanitizeCommands(kv.get()[pathKey(p)]),
    set: (p, list) => kv.set({ ...kv.get(), [pathKey(p)]: sanitizeCommands(list) })
  }
}

/** Saved commands live in the hub's userData (`commands.json`), never inside a project folder. */
export function createCommandsStore(): CommandsStore {
  const store = new Store<{ lists: Record<string, SavedCommand[]> }>({
    name: 'commands',
    clearInvalidConfig: true,
    defaults: { lists: {} }
  })
  return createCommandsStoreOn({ get: () => store.get('lists'), set: (v) => store.set('lists', v) })
}
