import Store from 'electron-store'
import { pathKey } from '../projects/scanner'
import { sanitizeDoc, type NoteDoc } from '@shared/projects/notes'

export interface NotesStore {
  /** `null` = the global scratch list on Home. */
  get(path: string | null): NoteDoc
  set(path: string | null, doc: unknown): void
}

export interface NotesKv {
  get(): Record<string, NoteDoc>
  set(v: Record<string, NoteDoc>): void
}

const SCRATCH_KEY = '::scratch'

export function createNotesStoreOn(kv: NotesKv): NotesStore {
  const key = (p: string | null): string => (p === null ? SCRATCH_KEY : pathKey(p))
  return {
    get: (p) => sanitizeDoc(kv.get()[key(p)]),
    set: (p, doc) => kv.set({ ...kv.get(), [key(p)]: sanitizeDoc(doc) })
  }
}

/** Notes + todos live in the hub's own userData (`notes.json`), never inside a project folder. */
export function createNotesStore(): NotesStore {
  const store = new Store<{ docs: Record<string, NoteDoc> }>({
    name: 'notes',
    clearInvalidConfig: true,
    defaults: { docs: {} }
  })
  return createNotesStoreOn({ get: () => store.get('docs'), set: (v) => store.set('docs', v) })
}
