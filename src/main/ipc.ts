import { BrowserWindow, clipboard, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IPC, THEMES, type AuthChoice, type PingResult, type ThemeId } from '@shared/ipc'
import { migrateStoredTheme, settings } from './store/settings'
import { MAX_CLIP_CHARS } from '@shared/projects/notesPrompt'
import { isBondLevel } from '@shared/mascot/bond'
import { PERSONA_EVENTS, type PersonaEvent } from '@shared/mascot/persona'
import { apiKeyForDirectCall, chooseAuth, childEnvForCurrentAuth, getAuthState, resetAuth } from './claude/auth'
import { freshPersonaLine } from './claude/persona'
import { oneShot } from './claude/ping'
import { registerProjectIpc } from './projects/service'
import { registerPacksIpc } from './packs/packsIpc'
import { packManifest } from './packs/packs'
import { registerSessionIpc } from './claude/sessionIpc'
import { createNotesStore } from './store/notes'
import { createSessionOrgStore } from './store/sessionOrg'
import { createLayoutStore } from './store/layouts'
import { registerVoiceIpc } from './voice/voiceIpc'
import { registerTerminalIpc } from './terminal/terminalIpc'
import { registerTasksIpc } from './tasks/tasksIpc'
import { registerGitIpc } from './git/gitIpc'
import { logTodoChanges, registerStatsIpc } from './stats/statsIpc'
import { registerLimitsIpc } from './limits/limitsIpc'
import { recordDirect, recordOneShot, registerUsageIpc } from './usage/usageIpc'

const win = (e: Electron.IpcMainEvent | IpcMainInvokeEvent): BrowserWindow | null =>
  BrowserWindow.fromWebContents(e.sender)

export function registerIpc(): void {
  ipcMain.on(IPC.winMinimize, (e) => win(e)?.minimize())
  ipcMain.on(IPC.winToggleMax, (e) => {
    const w = win(e)
    if (w) w.isMaximized() ? w.unmaximize() : w.maximize()
  })
  // Close hides to the tray; tray → Quit exits.
  ipcMain.on(IPC.winClose, (e) => win(e)?.hide())

  ipcMain.handle(IPC.themeGet, () => migrateStoredTheme())
  ipcMain.handle(IPC.themeSet, (_e, theme: unknown) => {
    if (!THEMES.includes(theme as ThemeId)) throw new Error('Unknown theme')
    settings().set('theme', theme as ThemeId)
  })

  const notes = createNotesStore()
  ipcMain.handle(IPC.notesGet, (_e, path: unknown) => notes.get(typeof path === 'string' ? path : null))
  ipcMain.handle(IPC.notesSet, (_e, path: unknown, doc: unknown) => {
    const key = typeof path === 'string' ? path : null
    const before = notes.get(key)
    notes.set(key, doc)
    logTodoChanges(key, before, notes.get(key)) // phase 31: counts only
  })

  const orgs = createSessionOrgStore()
  const orgPath = (p: unknown): string => {
    if (typeof p !== 'string' || !p) throw new Error('Invalid path')
    return p
  }
  ipcMain.handle(IPC.sessionOrgGet, (_e, path: unknown) => orgs.get(orgPath(path)))
  ipcMain.handle(IPC.sessionOrgSet, (_e, path: unknown, org: unknown) => orgs.set(orgPath(path), org))

  const layouts = createLayoutStore()
  const pageId = (p: unknown): string => {
    if (typeof p !== 'string' || !p || p.length > 64) throw new Error('Invalid page')
    return p
  }
  ipcMain.handle(IPC.layoutGet, (_e, page: unknown) => layouts.get(pageId(page)))
  ipcMain.handle(IPC.layoutSet, (_e, page: unknown, l: unknown) => layouts.set(pageId(page), l))
  ipcMain.handle(IPC.layoutReset, (_e, page: unknown) => layouts.reset(pageId(page)))
  ipcMain.handle(IPC.layoutPresets, (_e, page: unknown) => layouts.presets(pageId(page)))
  ipcMain.handle(IPC.layoutSavePreset, (_e, page: unknown, name: unknown, l: unknown) => layouts.savePreset(pageId(page), name, l))
  ipcMain.handle(IPC.layoutDeletePreset, (_e, page: unknown, name: unknown) => layouts.deletePreset(pageId(page), name))

  ipcMain.handle(IPC.clipboardWrite, (_e, text: unknown) => {
    if (typeof text !== 'string' || text.length > MAX_CLIP_CHARS) throw new Error('Invalid clipboard text')
    clipboard.writeText(text)
  })

  ipcMain.handle(IPC.firstRunGet, () => settings().get('firstRunDone') === true)
  ipcMain.handle(IPC.firstRunSet, (_e, done: unknown) => {
    if (typeof done !== 'boolean') throw new Error('Invalid value')
    settings().set('firstRunDone', done)
  })

  ipcMain.handle(IPC.authGetState, () => getAuthState())
  ipcMain.handle(IPC.authChoose, (_e, choice: unknown) => chooseAuth(validateChoice(choice)))
  ipcMain.handle(IPC.authReset, () => resetAuth())
  ipcMain.handle(IPC.authPing, async (): Promise<PingResult> => {
    try {
      const { env } = childEnvForCurrentAuth()
      const r = await oneShot('Say hello in five words or fewer.', env, {}, 60_000)
      return { ok: r.ok, text: r.text, error: r.error }
    } catch (e) {
      return { ok: false, text: '', error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.personaFreshLine, async (_e, event: unknown, bond: unknown, character: unknown): Promise<string | null> => {
    if (!PERSONA_EVENTS.includes(event as PersonaEvent)) return null
    try {
      const { mode, env } = childEnvForCurrentAuth()
      return await freshPersonaLine(event as PersonaEvent, {
        mode,
        bond: isBondLevel(bond) ? bond : 0,
        persona: (await packManifest(character))?.persona,
        apiKey: mode === 'api-key' ? apiKeyForDirectCall() : null,
        env,
        onUsage: (model, t) => recordDirect('persona', model, t),
        oneShot: async (prompt, e2, extra, ms) => {
          const r = await oneShot(prompt, e2, extra, ms)
          recordOneShot('persona', r.messages)
          return r
        }
      })
    } catch {
      return null
    }
  })

  registerProjectIpc()
  registerPacksIpc()
  registerSessionIpc()
  registerVoiceIpc()
  registerTerminalIpc()
  registerTasksIpc()
  registerUsageIpc()
  registerLimitsIpc()
  registerGitIpc()
  registerStatsIpc()
}

function validateChoice(c: unknown): AuthChoice {
  if (typeof c === 'object' && c !== null) {
    const o = c as Record<string, unknown>
    if (o.mode === 'api-key' && typeof o.apiKey === 'string') return { mode: 'api-key', apiKey: o.apiKey }
    if (o.mode === 'local-login' && o.acknowledgeWarning === true) return { mode: 'local-login', acknowledgeWarning: true }
  }
  throw new Error('Invalid auth choice')
}
