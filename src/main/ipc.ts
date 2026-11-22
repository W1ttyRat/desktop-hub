import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IPC, THEMES, type AuthChoice, type PingResult, type ThemeId } from '@shared/ipc'
import { settings } from './store/settings'
import { chooseAuth, childEnvForCurrentAuth, getAuthState, resetAuth } from './claude/auth'
import { oneShot } from './claude/ping'
import { registerProjectIpc } from './projects/service'
import { registerSessionIpc } from './claude/sessionIpc'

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

  ipcMain.handle(IPC.themeGet, () => settings().get('theme'))
  ipcMain.handle(IPC.themeSet, (_e, theme: unknown) => {
    if (!THEMES.includes(theme as ThemeId)) throw new Error('Unknown theme')
    settings().set('theme', theme as ThemeId)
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

  registerProjectIpc()
  registerSessionIpc()
}

function validateChoice(c: unknown): AuthChoice {
  if (typeof c === 'object' && c !== null) {
    const o = c as Record<string, unknown>
    if (o.mode === 'api-key' && typeof o.apiKey === 'string') return { mode: 'api-key', apiKey: o.apiKey }
    if (o.mode === 'local-login' && o.acknowledgeWarning === true) return { mode: 'local-login', acknowledgeWarning: true }
  }
  throw new Error('Invalid auth choice')
}
