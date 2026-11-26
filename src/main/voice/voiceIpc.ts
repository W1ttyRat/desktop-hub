import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, app, ipcMain, net } from 'electron'
import { IPC } from '@shared/ipc'
import { MAX_SPOKEN_CHARS, VOICE_PROFILES, isVoiceCharacter, type VoiceCharacter, type VoiceEvent } from '@shared/voice'
import { VoiceHost } from './host'
import { NeuralSpeaker } from './neuralSpeaker'
import { SynthClient } from './synth'
import { VoiceModel } from './voiceModel'

let host: VoiceHost | null = null
let neural: NeuralSpeaker | null = null
let model: VoiceModel | null = null
const synthClient = new SynthClient()
/** Bumped by every speak and stop, so a late fallback never talks over a newer request. */
let request = 0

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

function getModel(): VoiceModel {
  model ??= new VoiceModel(
    join(app.getPath('userData'), 'voice-models'),
    (status) => send({ kind: 'model', status }),
    (url) => net.fetch(url)
  )
  return model
}

function getNeural(): NeuralSpeaker {
  neural ??= new NeuralSpeaker({
    synth: (text, voice, wavPath) => synthClient.synth({ modelDir: getModel().dir, text, ...voice, wavPath }),
    play: (path) => getHost().play(path),
    stopPlayback: () => host?.stopSpeaking(),
    remove: (path) => void rm(path, { force: true }).catch(() => {}),
    emit: send,
    tmpDir: app.getPath('temp')
  })
  return neural
}

function stopSpeaking(): void {
  request++
  neural?.stop()
  host?.stopSpeaking()
}

/** The character's natural voice when it is installed; Windows speech otherwise, or when it fails. */
async function speak(text: string, character?: VoiceCharacter): Promise<void> {
  stopSpeaking()
  const mine = request
  if (character && getModel().status().state === 'ready') {
    try {
      // The audio is played by the voice host, so it has to be running.
      await getHost().start()
      if (mine !== request) return
      await getNeural().speak(text, VOICE_PROFILES[character].neural)
      return
    } catch (e) {
      console.warn('Natural voice failed, using Windows speech:', e instanceof Error ? e.message : e)
    }
  }
  if (mine === request) await getHost().speak(text, character)
}

export function registerVoiceIpc(): void {
  ipcMain.handle(IPC.voiceWarm, async () => {
    await getHost().start()
  })
  ipcMain.handle(IPC.voiceListenStart, () => getHost().startListening())
  ipcMain.handle(IPC.voiceListenStop, () => getHost().stopListening())
  ipcMain.handle(IPC.voiceSpeak, async (_e, text: unknown, character: unknown) => {
    if (typeof text !== 'string' || !text.trim()) return
    await speak(text.slice(0, MAX_SPOKEN_CHARS * 2), isVoiceCharacter(character) ? character : undefined)
  })
  ipcMain.handle(IPC.voiceStopSpeak, () => stopSpeaking())
  ipcMain.handle(IPC.voiceModelStatus, () => getModel().status())
  // Progress arrives as `model` voice events.
  ipcMain.handle(IPC.voiceModelInstall, () => void getModel().install())
}

export function shutdownVoice(): void {
  neural?.stop()
  synthClient.stop()
  host?.shutdown()
  host = null
}
