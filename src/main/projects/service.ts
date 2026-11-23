// Project list service: scanner + persisted prefs + watcher + IPC handlers.
import { BrowserWindow, app, dialog, ipcMain } from 'electron'
import { join, resolve } from 'node:path'
import { IPC, type GitInfo, type Project } from '@shared/ipc'
import { projectStore, type ProjectStore } from '../store/projects'
import { pathKey, scanFolders, toProjects } from './scanner'
import { readGitInfo } from './gitInfo'
import { watchProjectRoots, type ProjectWatcher } from './watcher'

let watcher: ProjectWatcher | null = null
let current: Project[] = []

/**
 * Only %USERPROFILE%\Documents. Not app.getPath('documents'): that known folder can be redirected
 * (here to OneDrive, mostly app data). Anything else is added as a manual folder. See DECISIONS.
 */
const documentsDirs = (): string[] => [join(app.getPath('home'), 'Documents')]

async function rescan(): Promise<Project[]> {
  const s = projectStore()
  const folders = await scanFolders({ documentsDirs: documentsDirs(), manualDirs: s.get('manualFolders') })
  current = toProjects(folders, { pinned: s.get('pinned'), hidden: s.get('hidden') })
  return current
}

function broadcast(projects: Project[]): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.projectsChanged, projects)
}

async function restartWatcher(): Promise<void> {
  await watcher?.close()
  watcher = watchProjectRoots([...documentsDirs(), ...projectStore().get('manualFolders')], () => {
    rescan()
      .then(broadcast)
      .catch((e: unknown) => console.warn('[projects] rescan failed:', e instanceof Error ? e.message : e))
  })
}

/** Only paths the scanner currently lists may be pinned/hidden/removed. */
function knownPath(raw: unknown): Project {
  if (typeof raw !== 'string') throw new Error('Invalid path')
  const key = pathKey(raw)
  const p = current.find((x) => pathKey(x.path) === key)
  if (!p) throw new Error('Unknown project')
  return p
}

function toggle(list: keyof Omit<ProjectStore, 'manualFolders'>, path: string, on: boolean): void {
  const s = projectStore()
  const key = pathKey(path)
  const rest = s.get(list).filter((x) => pathKey(x) !== key)
  s.set(list, on ? [...rest, path] : rest)
}

export function registerProjectIpc(): void {
  ipcMain.handle(IPC.projectsList, () => rescan())

  ipcMain.handle(IPC.projectsAddManual, async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts: Electron.OpenDialogOptions = { title: 'Add project folder', properties: ['openDirectory'] }
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    const picked = r.canceled ? undefined : r.filePaths[0]
    if (picked) {
      const p = resolve(picked)
      const s = projectStore()
      const key = pathKey(p)
      const inDocs = current.some((x) => x.source === 'documents' && pathKey(x.path) === key)
      if (!inDocs && !s.get('manualFolders').some((x) => pathKey(x) === key)) {
        s.set('manualFolders', [...s.get('manualFolders'), p])
        await restartWatcher()
      }
    }
    return rescan()
  })

  ipcMain.handle(IPC.projectsRemoveManual, async (_e, raw: unknown) => {
    const p = knownPath(raw)
    if (p.source !== 'manual') throw new Error('Only manual folders can be removed')
    const key = pathKey(p.path)
    const s = projectStore()
    s.set('manualFolders', s.get('manualFolders').filter((x) => pathKey(x) !== key))
    toggle('pinned', p.path, false)
    toggle('hidden', p.path, false)
    await restartWatcher()
    return rescan()
  })

  ipcMain.handle(IPC.projectsSetPinned, (_e, raw: unknown, on: unknown) => {
    if (typeof on !== 'boolean') throw new Error('Invalid flag')
    toggle('pinned', knownPath(raw).path, on)
    return rescan()
  })

  ipcMain.handle(IPC.projectsSetHidden, (_e, raw: unknown, on: unknown) => {
    if (typeof on !== 'boolean') throw new Error('Invalid flag')
    toggle('hidden', knownPath(raw).path, on)
    return rescan()
  })

  ipcMain.handle(IPC.projectsGitInfo, async (_e, raw: unknown): Promise<GitInfo> => {
    const p = knownPath(raw)
    if (p.missing) return { isRepo: false, branch: null, dirtyCount: 0, ahead: 0, behind: 0, lastCommit: null }
    return readGitInfo(p.path)
  })

  rescan()
    .then(restartWatcher)
    .catch((e: unknown) => console.warn('[projects] initial scan failed:', e instanceof Error ? e.message : e))
}

/** Paths of every project the scanner lists (used to validate session opens from the renderer). */
export async function listKnownProjectPaths(): Promise<string[]> {
  if (current.length === 0) await rescan()
  return current.map((p) => p.path)
}

/** Visible (not hidden, not missing) projects, for background routines. */
export async function listVisibleProjects(): Promise<Project[]> {
  if (current.length === 0) await rescan()
  return current.filter((p) => !p.hidden && !p.missing)
}

export async function stopProjectWatcher(): Promise<void> {
  await watcher?.close()
  watcher = null
}
