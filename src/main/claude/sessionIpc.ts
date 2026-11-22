import { existsSync } from 'node:fs'
import { BrowserWindow, ipcMain } from 'electron'
import { getSessionMessages, query } from '@anthropic-ai/claude-agent-sdk'
import { IPC, type OpenSessionResult, type SessionEvent, type SessionEventBody } from '@shared/ipc'
import { createSessionIndex } from '../store/sessions'
import { pathKey } from '../projects/scanner'
import { listKnownProjectPaths } from '../projects/service'
import { childEnvForCurrentAuth } from './auth'
import { mapMessageBody } from './mapMessage'
import { claudeExecutablePath } from './sdkPaths'
import { SessionManager } from './sessionManager'

let manager: SessionManager | null = null

function broadcast(e: SessionEvent): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.sessionEvent, e)
}

function getManager(): SessionManager {
  manager ??= new SessionManager({
    queryFn: query,
    getEnv: () => childEnvForCurrentAuth().env,
    executablePath: claudeExecutablePath,
    emit: broadcast,
    index: createSessionIndex(),
    pathExists: existsSync
  })
  return manager
}

const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string' || !v) throw new Error(`Invalid ${what}`)
  return v
}

async function loadHistory(cwd: string, sessionId: string): Promise<SessionEventBody[]> {
  try {
    const msgs = await getSessionMessages(sessionId, { dir: cwd })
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

export function registerSessionIpc(): void {
  ipcMain.handle(IPC.sessionOpen, async (_e, req: unknown): Promise<OpenSessionResult> => {
    const r = (req ?? {}) as Record<string, unknown>
    const path = str(r.path, 'path')
    const resume = r.resumeSessionId === undefined ? undefined : str(r.resumeSessionId, 'session id')
    const known = (await listKnownProjectPaths()).find((p) => pathKey(p) === pathKey(path))
    if (!known) throw new Error('Unknown project')
    const tabId = getManager().open(known, resume)
    return { tabId, history: resume ? await loadHistory(known, resume) : [] }
  })
  ipcMain.handle(IPC.sessionSend, (_e, tabId: unknown, text: unknown) =>
    getManager().send(str(tabId, 'tab'), typeof text === 'string' ? text : '')
  )
  ipcMain.handle(IPC.sessionInterrupt, (_e, tabId: unknown) => getManager().interrupt(str(tabId, 'tab')))
  ipcMain.handle(IPC.sessionSetModel, (_e, tabId: unknown, model: unknown) =>
    getManager().setModel(str(tabId, 'tab'), str(model, 'model'))
  )
  ipcMain.handle(IPC.sessionClose, (_e, tabId: unknown) => getManager().close(str(tabId, 'tab')))
  ipcMain.handle(IPC.sessionList, (_e, path: unknown) => createSessionIndex().list(str(path, 'path')))
}

/** App quit: kill every Claude child process. */
export function closeAllSessions(): void {
  manager?.closeAll()
}
