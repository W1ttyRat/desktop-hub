import { BrowserWindow, ipcMain, session, shell, WebContentsView } from 'electron'
import { IPC } from '@shared/ipc'
import { isBrowsableUrl, normalizeBrowserUrl, type BrowserAction, type BrowserBounds, type BrowserState } from '@shared/tools/browser'

/**
 * In-app browser tabs: one WebContentsView per tab, drawn over the HUD at the bounds the renderer reports.
 * Own persistent partition, no preload, no Node, sandboxed; only http(s) may load; every permission request is denied.
 * The HUD renderer (strict CSP) never loads remote content itself.
 */
const PARTITION = 'persist:hub-browser'
const MAX_VIEWS = 8

interface Entry {
  view: WebContentsView
  state: BrowserState
  attached: boolean
}

const entries = new Map<string, Entry>()
let permissionsLocked = false

const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string' || !v || v.length > 2048) throw new Error(`Invalid ${what}`)
  return v
}

function lockPermissions(): void {
  if (permissionsLocked) return
  permissionsLocked = true
  const ses = session.fromPartition(PARTITION)
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
  ses.setPermissionCheckHandler(() => false)
}

export function registerBrowserIpc(getHud: () => BrowserWindow | null): void {
  const fromHud = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): BrowserWindow => {
    const hud = getHud()
    if (!hud || hud.isDestroyed() || e.sender !== hud.webContents) throw new Error('Not allowed')
    return hud
  }
  const push = (en: Entry): void => {
    const hud = getHud()
    if (hud && !hud.isDestroyed()) hud.webContents.send(IPC.browserState, { ...en.state })
  }
  const sync = (en: Entry, patch: Partial<BrowserState> = {}): void => {
    const wc = en.view.webContents
    en.state = {
      ...en.state,
      url: wc.getURL() || en.state.url,
      title: wc.getTitle() || en.state.title,
      loading: wc.isLoading(),
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward(),
      ...patch
    }
    push(en)
  }
  const load = (en: Entry, raw: string): void => {
    const url = normalizeBrowserUrl(raw)
    if (!url) return sync(en, { error: 'Only http:// and https:// addresses can be opened here.' })
    sync(en, { error: undefined, url })
    en.view.webContents.loadURL(url).catch(() => sync(en, { error: 'Could not load this page.' }))
  }
  const detach = (en: Entry, hud: BrowserWindow | null): void => {
    if (en.attached && hud && !hud.isDestroyed()) hud.contentView.removeChildView(en.view)
    en.attached = false
  }

  ipcMain.handle(IPC.browserOpen, (e, id: unknown, url: unknown): BrowserState => {
    fromHud(e)
    const key = str(id, 'id')
    lockPermissions()
    let en = entries.get(key)
    if (!en) {
      if (entries.size >= MAX_VIEWS) throw new Error('Too many browser tabs open')
      const view = new WebContentsView({
        webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, spellcheck: false }
      })
      const created: Entry = { view, attached: false, state: { id: key, url: '', title: '', loading: false, canGoBack: false, canGoForward: false } }
      entries.set(key, created)
      en = created
      const wc = view.webContents
      wc.setWindowOpenHandler(({ url: u }) => {
        if (isBrowsableUrl(u)) load(created, u)
        return { action: 'deny' }
      })
      wc.on('will-navigate', (ev, u) => {
        if (!isBrowsableUrl(u)) {
          ev.preventDefault()
          sync(created, { error: 'Blocked a non-http(s) address.' })
        }
      })
      wc.on('will-redirect', (ev, u) => {
        if (!isBrowsableUrl(u)) ev.preventDefault()
      })
      for (const ev of ['did-navigate', 'did-navigate-in-page', 'page-title-updated', 'did-start-loading', 'did-stop-loading'] as const)
        wc.on(ev as 'did-navigate', () => sync(created))
      wc.on('did-fail-load', (_ev, code, desc, _u, isMain) => {
        if (isMain && code !== -3) sync(created, { error: `Could not load this page (${desc}).` })
      })
    }
    if (typeof url === 'string' && url) load(en, url)
    else push(en)
    return { ...en.state }
  })

  ipcMain.on(IPC.browserBounds, (e, id: unknown, b: unknown) => {
    const hud = fromHud(e)
    const en = typeof id === 'string' ? entries.get(id) : undefined
    if (!en) return
    const r = b as Partial<BrowserBounds> | null
    const ok = r && [r.x, r.y, r.width, r.height].every((n) => typeof n === 'number' && Number.isFinite(n)) && r.width! > 0 && r.height! > 0
    if (!ok) return detach(en, hud)
    if (!en.attached) {
      hud.contentView.addChildView(en.view)
      en.attached = true
    }
    // The renderer reports CSS px; the view is placed in window px, which differ by the UI scale (zoom factor).
    const z = hud.webContents.getZoomFactor()
    const px = (n: number): number => Math.round(n * z)
    en.view.setBounds({ x: px(r.x!), y: px(r.y!), width: px(r.width!), height: px(r.height!) })
  })

  ipcMain.handle(IPC.browserNav, (e, id: unknown, action: unknown) => {
    fromHud(e)
    const en = entries.get(str(id, 'id'))
    if (!en) return
    const wc = en.view.webContents
    switch (action as BrowserAction) {
      case 'back':
        if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
        break
      case 'forward':
        if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
        break
      case 'reload':
        wc.reload()
        break
      case 'stop':
        wc.stop()
        break
      default:
        throw new Error('Invalid action')
    }
  })
  ipcMain.handle(IPC.browserGo, (e, id: unknown, url: unknown) => {
    fromHud(e)
    const en = entries.get(str(id, 'id'))
    if (en) load(en, str(url, 'url'))
  })
  ipcMain.handle(IPC.browserExternal, (e, id: unknown) => {
    fromHud(e)
    const en = entries.get(str(id, 'id'))
    const url = en?.view.webContents.getURL()
    if (url && isBrowsableUrl(url)) void shell.openExternal(url)
  })
  ipcMain.handle(IPC.browserClose, (e, id: unknown) => {
    const hud = fromHud(e)
    const key = str(id, 'id')
    const en = entries.get(key)
    if (!en) return
    detach(en, hud)
    entries.delete(key)
    if (!en.view.webContents.isDestroyed()) en.view.webContents.close()
  })
}
