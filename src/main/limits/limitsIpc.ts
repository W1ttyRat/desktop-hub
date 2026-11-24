import { BrowserWindow, ipcMain } from 'electron'
import type { SDKRateLimitInfo } from '@anthropic-ai/claude-agent-sdk'
import { IPC } from '@shared/ipc'
import { createLimitsStore } from '../store/limits'
import { openSessionCount, readLimitsUsage } from '../claude/sessionIpc'
import { LimitsService } from './service'

let service: LimitsService | null = null

const hudVisible = (): boolean =>
  BrowserWindow.getAllWindows().some((w) => {
    const url = w.webContents.getURL()
    return !w.isDestroyed() && w.isVisible() && !w.isMinimized() && !/pet\.html|quick\.html/.test(url)
  })

export function limits(): LimitsService {
  if (!service) {
    const store = createLimitsStore()
    service = new LimitsService({
      load: store.load,
      save: store.save,
      fetchUsage: readLimitsUsage,
      hasSession: () => openSessionCount() > 0,
      hudVisible,
      emit: (v) => {
        for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(IPC.limitsChanged, v)
      },
      warn: (m) => console.warn(m)
    })
    service.start()
  }
  return service
}

export function limitsOnEvent(info: SDKRateLimitInfo): void {
  limits().onEvent(info)
}

/** A turn ended: read the real numbers once (throttled in the service). */
export function limitsOnTurnEnd(): void {
  void limits().refresh()
}

export function registerLimitsIpc(): void {
  ipcMain.handle(IPC.limitsGet, () => limits().view())
  ipcMain.handle(IPC.limitsRefresh, async () => {
    await limits().refresh()
    return limits().view()
  })
}
