import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { MAX_SPOKEN_CHARS, isVoiceCharacter, type VoiceEvent } from '@shared/voice'
import { VoiceHost } from './host'

let host: VoiceHost | null = null

function send(e: VoiceEvent): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.voiceEvent, e)
}

function getHost(): VoiceHost {
  if (!host) {
    host = new VoiceHost()
    host.onEvent = (ev) => {
      if (ev.t === 'viseme') send({ kind: 'viseme', id: ev.id, ms: ev.ms })
      else if (ev.t === 'speak-start') send({ kind: 'speak-start' })
      else if (ev.t === 'speak-end') send({ kind: 'speak-end' })
      // A dead host also ends any speech in progress, so the mouth never sticks open.
      else if (ev.t === 'error') send({ kind: 'error', message: ev.message })
    }
  }
  return host
}

export function registerVoiceIpc(): void {
  ipcMain.handle(IPC.voiceWarm, async () => {
    await getHost().start()
  })
  ipcMain.handle(IPC.voiceListenStart, () => getHost().startListening())
  ipcMain.handle(IPC.voiceListenStop, () => getHost().stopListening())
  ipcMain.handle(IPC.voiceSpeak, async (_e, text: unknown, character: unknown) => {
    if (typeof text !== 'string' || !text.trim()) return
    await getHost().speak(text.slice(0, MAX_SPOKEN_CHARS * 2), isVoiceCharacter(character) ? character : undefined)
  })
  ipcMain.handle(IPC.voiceStopSpeak, () => {
    host?.stopSpeaking()
  })
}

export function shutdownVoice(): void {
  host?.shutdown()
  host = null
}
