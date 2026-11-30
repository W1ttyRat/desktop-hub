import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { sanitizePcNotify, shouldReact, type PcNotifySettings, type PcNotifySource, type PcNotifyState, type PcNotifyStatus } from '@shared/notifications/pcnotify'
import { settings } from '../store/settings'
import { PcNotifyListener } from './listener'

let status: PcNotifyStatus = 'off'
const get = (): PcNotifySettings => sanitizePcNotify(settings().get('pcNotify'))
const state = (): PcNotifyState => ({ settings: get(), status })

function broadcast(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload)
}

const listener = new PcNotifyListener({
  onNew: (source: PcNotifySource) => {
    if (shouldReact(get(), source)) broadcast(IPC.pcNotifyEvent, { source })
  },
  onStatus: (s) => {
    status = s
    broadcast(IPC.pcNotifyState, state())
  }
})

function sync(): void {
  if (get().enabled) listener.start()
  else if (listener.running) listener.stop()
  else status = 'off'
}

/** Registers IPC and starts the listener if it was switched on in a previous run. */
export function startPcNotify(): void {
  ipcMain.handle(IPC.pcNotifyGet, (): PcNotifyState => state())
  ipcMain.handle(IPC.pcNotifySet, (_e, next: unknown): PcNotifyState => {
    settings().set('pcNotify', sanitizePcNotify(next))
    sync()
    return state()
  })
  sync()
}

export function shutdownPcNotify(): void {
  if (listener.running) listener.stop()
}
