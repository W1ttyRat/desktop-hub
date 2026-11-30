import { BrowserWindow, ipcMain, powerMonitor, safeStorage } from 'electron'
import { IPC } from '@shared/ipc'
import { sanitizePhone, validTopic, type PhoneEventKind, type PhoneMessage, type PhoneResult, type PhoneState } from '@shared/notifications/phone'
import { settings } from '../store/settings'
import { createPhoneService, type PhoneService } from './service'
import { ntfySink } from './sink'

const IDLE_AWAY_SEC = 120

let hudFocused: () => boolean = () => false
let service: PhoneService | null = null

const get = (): ReturnType<typeof sanitizePhone> => sanitizePhone(settings().get('phone'))

function topic(): string | null {
  const enc = settings().get('phoneTopic')
  if (!enc || !safeStorage.isEncryptionAvailable()) return null
  try {
    return safeStorage.decryptString(Buffer.from(enc, 'base64'))
  } catch {
    return null
  }
}

const state = (): PhoneState => ({
  settings: get(),
  hasTopic: !!settings().get('phoneTopic'),
  last: (settings().get('phoneLast') as PhoneResult | null) ?? null
})

function broadcast(): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(IPC.phoneState, state())
}

function svc(): PhoneService {
  service ??= createPhoneService({
    settings: get,
    topic,
    makeSink: ntfySink,
    away: () => !hudFocused() || powerMonitor.getSystemIdleTime() >= IDLE_AWAY_SEC,
    onResult: (r) => {
      settings().set('phoneLast', r)
      broadcast()
    }
  })
  return service
}

/** Called from the task/routine/report alert code. Safe to call before registration. */
export function notifyPhone(kind: PhoneEventKind, key: string, build: (hideNames: boolean) => PhoneMessage): void {
  svc().notify(kind, key, build)
}

export function registerPhoneIpc(isHudFocused: () => boolean): void {
  hudFocused = isHudFocused
  ipcMain.handle(IPC.phoneGet, (): PhoneState => state())
  ipcMain.handle(IPC.phoneSet, (_e, next: unknown): PhoneState => {
    settings().set('phone', sanitizePhone(next))
    return state()
  })
  ipcMain.handle(IPC.phoneSetTopic, (_e, t: unknown): PhoneState => {
    if (t === null || t === '') settings().set('phoneTopic', null)
    else {
      if (!validTopic(t)) throw new Error('Topic must be 6–120 letters, digits, - or _.')
      if (!safeStorage.isEncryptionAvailable()) throw new Error('OS encryption (safeStorage) is not available.')
      settings().set('phoneTopic', safeStorage.encryptString(t).toString('base64'))
    }
    return state()
  })
  ipcMain.handle(IPC.phoneTest, async (): Promise<PhoneState> => {
    await svc().test()
    return state()
  })
}
