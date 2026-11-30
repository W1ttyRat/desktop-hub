// IPC: Character pack contracts.
import type { BuiltinLive2d } from '../mascot/live2d'
import type { PackId, PackInfo, PackPose } from '../packs/manifest'

export type PackImportResult = { status: 'imported'; pack: PackInfo } | { status: 'invalid'; problems: string[] } | { status: 'canceled' }

/** Part of `window.hub`; see HubApi in ./index. */
export interface PacksApi {
  packs: {
    list(): Promise<PackInfo[]>
    /** Asks for a .zip or a folder. `name` replaces the pack's own name; a name in use gets a number. */
    import(kind: 'zip' | 'folder', name: string): Promise<PackImportResult>
    /** A dropped .zip or folder. */
    importFile(file: File, name: string): Promise<PackImportResult>
    /** Asks where to save; false when canceled. */
    export(character: BuiltinLive2d): Promise<boolean>
    remove(id: PackId): Promise<void>
    /** One pose's model files by their path in the pack. */
    files(id: PackId, pose: PackPose): Promise<Record<string, Uint8Array>>
    onChanged(cb: (packs: PackInfo[]) => void): () => void
  }
}

export const packsChannels = {
  packsList: 'packs:list',
  packsImport: 'packs:import',
  packsImportPath: 'packs:import-path',
  packsExport: 'packs:export',
  packsRemove: 'packs:remove',
  packsFiles: 'packs:files',
  packsChanged: 'packs:changed'
} as const
