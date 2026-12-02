import { existsSync } from 'node:fs'
import { BrowserWindow, ipcMain } from 'electron'
import { getSessionMessages, query } from '@anthropic-ai/claude-agent-sdk'
import {
  IPC,
  PERMISSION_MODE_IDS,
  REWIND_SCOPES,
  type OpenSessionResult,
  type PermissionModeId,
  type RewindScope,
  type SessionEvent,
  type SessionEventBody
} from '@shared/ipc'
import type { QuestionAnswer } from '@shared/ipc/questions'
import { checkUploads } from '@shared/chat/images'
import type { GitActionResult } from '@shared/git/git'
import type { WorktreesInfo } from '@shared/git/worktree'
import { isPresetId, type PresetId } from '@shared/projects/permissionPresets'
import { changed as gitChanged } from '../git/gitIpc'
import { baseBranch, createWorktree, listWorktrees, mergeWorktree, removeWorktree, worktreeOwner } from '../git/worktrees'
import { settings } from '../store/settings'
import { killTerminalsIn } from '../terminal/terminalIpc'
import { createPermissionStore } from '../store/permissions'
import { createSessionIndex } from '../store/sessions'
import { createTrustStore } from '../store/trust'
import { createSessionOrgStore } from '../store/sessionOrg'
import { pathKey } from '../projects/scanner'
import { logStat } from '../stats/statsIpc'
import { listKnownProjectPaths } from '../projects/service'
import { childEnvForCurrentAuth } from './auth'
import { mapMessageBody } from './mapMessage'
import { claudeExecutablePath } from './sdkPaths'
import { dropStaleCut, upTo } from './rewind'
import { SessionManager } from './sessionManager'
import { tracker } from '../tasks/tasksIpc'
import { isHudWindow } from '../windows/hud'
import { hubSessions } from '../outside/hubSessions'
import { recordSession } from '../usage/usageIpc'
import { limits, limitsOnEvent, limitsOnTurnEnd } from '../limits/limitsIpc'

let manager: SessionManager | null = null
const permissions = createPermissionStore()
const trust = createTrustStore()

const sessionIndex = (): ReturnType<typeof createSessionIndex> =>
  createSessionIndex(() => createSessionOrgStore().allProtected())

/** Phase 31: the light event log (kind + project only; no text or tool input is read). */
function logSessionStat(e: SessionEvent): void {
  const kind =
    e.kind === 'user' ? 'turn-start' : e.kind === 'result' ? 'turn-end' : e.kind === 'tool_use' ? 'tool' : e.kind === 'permission_request' ? 'permission' : null
  if (kind) logStat(kind, tracker.list().find((t) => t.id === e.tabId)?.path ?? null)
}

function broadcast(e: SessionEvent): void {
  if (e.kind === 'init') hubSessions.add(e.tabId, e.sessionId)
  logSessionStat(e)
  tracker.onSessionEvent(e)
  // Only the HUD shows the transcript, so the other windows are spared the image data.
  const bare: SessionEvent =
    e.kind === 'user' && e.images ? { ...e, images: undefined } : e.kind === 'changes' ? { ...e, files: [] } : e
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.sessionEvent, isHudWindow(w) ? e : bare)
}

function getManager(): SessionManager {
  manager ??= new SessionManager({
    queryFn: query,
    getEnv: () => childEnvForCurrentAuth().env,
    executablePath: claudeExecutablePath,
    emit: broadcast,
    onOpen: (tabId, cwd, dir) => {
      tracker.openSession(tabId, cwd)
      hubSessions.open(tabId, dir)
      limits().sessionsChanged()
    },
    onClose: (tabId) => {
      tracker.closeSession(tabId)
      hubSessions.close(tabId)
      limits().sessionsChanged()
    },
    onUsage: recordSession,
    onRateLimit: limitsOnEvent,
    onTurnEnd: limitsOnTurnEnd,
    index: sessionIndex(),
    history: (sessionId, dir) => getSessionMessages(sessionId, { dir }),
    permissions,
    pathExists: existsSync,
    isTrusted: (cwd) => trust.has(cwd)
  })
  return manager
}

const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string' || !v) throw new Error(`Invalid ${what}`)
  return v
}

const presetArg = (v: unknown): PresetId => {
  if (!isPresetId(v)) throw new Error('Invalid preset')
  return v
}

async function loadHistory(cwd: string, sessionId: string): Promise<SessionEventBody[]> {
  try {
    const msgs = upTo(await getSessionMessages(sessionId, { dir: cwd }), sessionIndex().get(sessionId)?.resumeAt)
    return msgs.flatMap((m) =>
      m.type === 'user' || m.type === 'assistant'
        ? m.parent_tool_use_id
          ? []
          : mapMessageBody(m.type, m.message, m.uuid, true)
        : []
    )
  } catch {
    return []
  }
}

/** Run before a resume: the manager and the history both read the saved cut from the index. */
async function checkSavedCut(sessionId: string): Promise<void> {
  const entry = sessionIndex().get(sessionId)
  if (!entry?.resumeAt) return
  const chain = await getSessionMessages(sessionId, { dir: entry.worktree?.path ?? entry.cwd }).catch(() => [])
  const fresh = dropStaleCut(entry, chain)
  if (fresh) sessionIndex().upsert(fresh)
}

async function knownPath(path: unknown): Promise<string> {
  const p = str(path, 'path')
  const known = (await listKnownProjectPaths()).find((k) => pathKey(k) === pathKey(p))
  if (!known) throw new Error('Unknown project')
  return known
}

/** An explicit choice is followed (and may fail); the saved default applies only where a worktree is possible. */
async function wantsWorktree(project: string, choice: unknown): Promise<boolean> {
  if (typeof choice === 'boolean') return choice
  return settings().get('worktreeDefault') && (await baseBranch(project)) !== null
}

function registerWorktreeIpc(): void {
  const isOpen = (path: string): boolean => manager?.isDirOpen(path) ?? false
  ipcMain.handle(IPC.worktreesInfo, async (_e, path: unknown): Promise<WorktreesInfo> => {
    const project = await knownPath(path)
    const [base, items] = await Promise.all([baseBranch(project), listWorktrees(project, isOpen)])
    return { available: base !== null, byDefault: settings().get('worktreeDefault'), items }
  })
  ipcMain.handle(IPC.worktreesSetDefault, (_e, on: unknown) => settings().set('worktreeDefault', on === true))
  ipcMain.handle(IPC.worktreesMerge, async (_e, path: unknown, wt: unknown) => {
    const project = await knownPath(path)
    const r = await mergeWorktree(project, str(wt, 'worktree'))
    gitChanged(project)
    return r
  })
  ipcMain.handle(IPC.worktreesRemove, async (_e, path: unknown, wt: unknown, force: unknown): Promise<GitActionResult> => {
    const project = await knownPath(path)
    const dir = str(wt, 'worktree')
    if (isOpen(dir)) return { ok: false, error: 'Close the session tab that works in this worktree first.' }
    if (!(await worktreeOwner(dir, [project]))) return { ok: false, error: 'Unknown worktree' }
    killTerminalsIn(dir)
    const r = await removeWorktree(project, dir, force === true)
    gitChanged(project)
    return r
  })
}

export function registerSessionIpc(): void {
  registerWorktreeIpc()
  ipcMain.handle(IPC.sessionOpen, async (_e, req: unknown): Promise<OpenSessionResult> => {
    const r = (req ?? {}) as Record<string, unknown>
    const path = str(r.path, 'path')
    const resume = r.resumeSessionId === undefined ? undefined : str(r.resumeSessionId, 'session id')
    const known = (await listKnownProjectPaths()).find((p) => pathKey(p) === pathKey(path))
    if (!known) throw new Error('Unknown project')
    const created = !resume && (await wantsWorktree(known, r.newBranch)) ? await createWorktree(known) : undefined
    if (resume) await checkSavedCut(resume)
    const tabId = getManager().open(known, resume, created)
    if (resume) hubSessions.add(tabId, resume)
    if (created) gitChanged(known)
    const worktree = created ?? (resume ? sessionIndex().get(resume)?.worktree : undefined)
    return {
      tabId,
      history: resume ? await loadHistory(worktree?.path ?? known, resume) : [],
      // A removed worktree is only where the history is read from: the tab must not point at the missing folder.
      ...(worktree && existsSync(worktree.path) ? { worktree } : {})
    }
  })
  ipcMain.handle(IPC.sessionSend, (_e, tabId: unknown, text: unknown, images: unknown) =>
    getManager().send(str(tabId, 'tab'), typeof text === 'string' ? text : '', checkUploads(images))
  )
  ipcMain.handle(IPC.sessionInterrupt, (_e, tabId: unknown) => getManager().interrupt(str(tabId, 'tab')))
  ipcMain.handle(IPC.sessionSetModel, (_e, tabId: unknown, model: unknown) =>
    getManager().setModel(str(tabId, 'tab'), str(model, 'model'))
  )
  ipcMain.handle(IPC.sessionSetPermissionMode, (_e, tabId: unknown, mode: unknown) => {
    if (!PERMISSION_MODE_IDS.includes(mode as PermissionModeId)) throw new Error('Invalid permission mode')
    return getManager().setPermissionMode(str(tabId, 'tab'), mode as PermissionModeId)
  })
  ipcMain.handle(IPC.sessionSetPreset, (_e, tabId: unknown, preset: unknown) =>
    getManager().setPreset(str(tabId, 'tab'), presetArg(preset))
  )
  ipcMain.handle(IPC.sessionProjectPreset, async (_e, path: unknown) => permissions.preset(await knownPath(path)))
  ipcMain.handle(IPC.sessionSetProjectPreset, async (_e, path: unknown, preset: unknown) =>
    permissions.setPreset(await knownPath(path), presetArg(preset))
  )
  ipcMain.handle(IPC.sessionRespondPermission, (_e, tabId: unknown, requestId: unknown, decision: unknown, answer?: unknown) => {
    if (decision !== 'allow' && decision !== 'deny' && decision !== 'always') throw new Error('Invalid decision')
    getManager().respondPermission(str(tabId, 'tab'), str(requestId, 'request'), decision, answer as QuestionAnswer | undefined)
  })
  ipcMain.handle(IPC.sessionRewindPreview, (_e, tabId: unknown, messageId: unknown) =>
    getManager().rewindPreview(str(tabId, 'tab'), str(messageId, 'message'))
  )
  ipcMain.handle(IPC.sessionRewind, (_e, tabId: unknown, messageId: unknown, scope: unknown) => {
    if (!REWIND_SCOPES.includes(scope as RewindScope)) throw new Error('Invalid rewind scope')
    return getManager().rewind(str(tabId, 'tab'), str(messageId, 'message'), scope as RewindScope)
  })
  ipcMain.handle(IPC.sessionRevertFile, (_e, tabId: unknown, changeId: unknown, path: unknown) =>
    getManager().revertFile(str(tabId, 'tab'), str(changeId, 'change'), str(path, 'path'))
  )
  ipcMain.handle(IPC.sessionClose, (_e, tabId: unknown) => getManager().close(str(tabId, 'tab')))
  ipcMain.handle(IPC.sessionTrusted, async (_e, path: unknown) => trust.has(await knownPath(path)))
  ipcMain.handle(IPC.sessionTrust, async (_e, path: unknown) => trust.add(await knownPath(path)))
  ipcMain.handle(IPC.sessionList, (_e, path: unknown) => sessionIndex().list(str(path, 'path')))
}

/** Phase 39: the limits service reads usage through the open sessions. */
export const readLimitsUsage = (): Promise<unknown> => getManager().readUsage()
export const openSessionCount = (): number => manager?.openCount ?? 0

/** App quit: kill every Claude child process. */
export function closeAllSessions(): void {
  manager?.closeAll()
}
