// IPC for character packs: list, import, export, remove and the model files. Tells every window when the list changes.
import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IPC } from '@shared/ipc'
import type { PackImportResult } from '@shared/ipc/packs'
import { LIVE2D_CHARACTERS, type BuiltinLive2d } from '@shared/mascot/live2d'
import { builtinManifest } from '@shared/packs/builtin'
import { isPackId, isPackPose, PackError, type PackId } from '@shared/packs/manifest'
import { exportBuiltin } from './exportBuiltin'
import { packStore } from './packs'

const toId = (v: unknown): PackId => {
  if (!isPackId(v)) throw new Error('Unknown character pack')
  return v
}

async function changed(): Promise<void> {
  const list = await packStore().list()
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.packsChanged, list)
}

async function install(path: string, name: unknown): Promise<PackImportResult> {
  try {
    const pack = await packStore().install(path, typeof name === 'string' ? name : undefined)
    await changed()
    return { status: 'imported', pack }
  } catch (e) {
    if (e instanceof PackError) return { status: 'invalid', problems: e.problems }
    console.warn('[packs] import failed:', e)
    return { status: 'invalid', problems: [`The pack could not be saved: ${e instanceof Error ? e.message : String(e)}`] }
  }
}

const parent = (e: IpcMainInvokeEvent): BrowserWindow => {
  const w = BrowserWindow.fromWebContents(e.sender)
  if (!w) throw new Error('No window')
  return w
}

export function registerPacksIpc(): void {
  ipcMain.handle(IPC.packsList, () => packStore().list())
  ipcMain.handle(IPC.packsFiles, (_e, id: unknown, pose: unknown) => {
    if (!isPackPose(pose)) throw new Error('Unknown pose')
    return packStore().files(toId(id), pose)
  })
  ipcMain.handle(IPC.packsRemove, async (_e, id: unknown) => {
    await packStore().remove(toId(id))
    await changed()
  })
  ipcMain.handle(IPC.packsImport, async (e, kind: unknown, name: unknown): Promise<PackImportResult> => {
    const folder = kind === 'folder'
    const r = await dialog.showOpenDialog(parent(e), {
      title: folder ? 'Import a character pack folder' : 'Import a character pack',
      properties: [folder ? 'openDirectory' : 'openFile'],
      ...(folder ? {} : { filters: [{ name: 'Character pack', extensions: ['zip'] }] })
    })
    const path = r.canceled ? undefined : r.filePaths[0]
    return path ? install(path, name) : { status: 'canceled' }
  })
  // A zip or folder dropped on the page; it is validated like a picked one.
  ipcMain.handle(IPC.packsImportPath, (_e, path: unknown, name: unknown): Promise<PackImportResult> | PackImportResult =>
    typeof path === 'string' && path ? install(path, name) : { status: 'invalid', problems: ['Drop a .zip file or a folder from this computer'] }
  )
  ipcMain.handle(IPC.packsExport, async (e, char: unknown): Promise<boolean> => {
    if (!LIVE2D_CHARACTERS.includes(char as BuiltinLive2d)) throw new Error('Only built-in characters can be exported')
    const c = char as BuiltinLive2d
    const r = await dialog.showSaveDialog(parent(e), {
      title: `Export ${builtinManifest(c).name} as a character pack`,
      defaultPath: `${c}-pack.zip`,
      filters: [{ name: 'Character pack', extensions: ['zip'] }]
    })
    if (r.canceled || !r.filePath) return false
    await exportBuiltin(c, r.filePath)
    return true
  })
}
