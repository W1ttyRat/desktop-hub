// Project list service: scanner + persisted prefs + watcher + IPC handlers.
import { BrowserWindow, app, dialog, ipcMain } from 'electron'
import { join, resolve } from 'node:path'
import { IPC, type GitInfo, type Project } from '@shared/ipc'
import { buildActivity, orderProjects, sanitizeListSettings, type ProjectListSettings } from '@shared/projects/projectList'
import { projectStore } from '../store/projects'
import { createSessionIndex } from '../store/sessions'
import { createActivityCache } from './activity'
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

const activity = createActivityCache({
  get: () => projectStore().get('gitActivity'),
  set: (v) => projectStore().set('gitActivity', v)
})

const listSettings = (): ProjectListSettings => sanitizeListSettings(projectStore().get('list'))

/** Adds activity (hub sessions + cached git) and puts the list in the saved order. */
function decorate(projects: readonly Project[]): Project[] {
  const now = Date.now()
  const sessions = new Map<string, number[]>()
  for (const s of createSessionIndex().all()) {
    const key = pathKey(s.cwd)
    sessions.set(key, [...(sessions.get(key) ?? []), s.lastUsed])
  }
  const withActivity = projects.map((p) => {
    const key = pathKey(p.path)
    const git = activity.get(key)
    return { ...p, activity: git ? buildActivity(sessions.get(key) ?? [], git, now) : null }
  })
  return orderProjects(withActivity, listSettings(), now)
}

/** Background git read; the windows get the list again only if something changed. */
function refreshActivity(): void {
  const targets = current.filter((p) => !p.missing).map((p) => ({ key: pathKey(p.path), path: p.path }))
  activity
    .refresh(targets)
    .then((changed) => {
      if (changed) broadcast((current = decorate(current)))
    })
    .catch((e: unknown) => console.warn('[projects] activity refresh failed:', e instanceof Error ? e.message : e))
}

async function rescan(): Promise<Project[]> {
  const s = projectStore()
  const folders = await scanFolders({ documentsDirs: documentsDirs(), manualDirs: s.get('manualFolders') })
  current = decorate(toProjects(folders, { pinned: s.get('pinned'), hidden: s.get('hidden') }))
  refreshActivity()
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

function toggle(list: 'pinned' | 'hidden', path: string, on: boolean): void {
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

  ipcMain.handle(IPC.projectsListSettings, () => listSettings())

  ipcMain.handle(IPC.projectsSetListSettings, (_e, raw: unknown) => {
    const next = sanitizeListSettings(raw)
    projectStore().set('list', next)
    broadcast((current = decorate(current)))
    return next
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
