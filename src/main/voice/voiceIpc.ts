import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, app, ipcMain, net } from 'electron'
import { IPC } from '@shared/ipc'
import type { VoiceModelStatus } from '@shared/voice/neuralSpeech'
import { isAudioChunk, isMicLight, type MicLight } from '@shared/voice/speech'
import { MAX_SPOKEN_CHARS, type DownloadId, type VoiceEvent } from '@shared/voice/voice'
import { characterVoice } from '../packs/packs'
import { VoiceHost } from './host'
import { NeuralSpeaker } from './neuralSpeaker'
import { RecognizerClient } from './recognizer'
import { SpeechInput } from './speechInput'
import { SynthClient } from './synth'
import { KOKORO, PARAKEET, VoiceModel, WAKE_MODEL, installAll, statusOfAll, type ModelSpec } from './voiceModel'

let host: VoiceHost | null = null
let neural: NeuralSpeaker | null = null
let speech: SpeechInput | null = null
let micLight: MicLight = 'off'
const models = new Map<ModelSpec, VoiceModel>()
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

const modelRoot = (): string => join(app.getPath('userData'), 'voice-models')

/** The models behind each download button. */
const DOWNLOADS: Record<DownloadId, readonly ModelSpec[]> = { voices: [KOKORO], speech: [PARAKEET, WAKE_MODEL] }
const downloadId = (v: unknown): DownloadId => (v === 'speech' ? 'speech' : 'voices')

function getModel(spec: ModelSpec = KOKORO): VoiceModel {
  let m = models.get(spec)
  if (!m) {
    const id: DownloadId = DOWNLOADS.voices.includes(spec) ? 'voices' : 'speech'
    m = new VoiceModel(
      modelRoot(),
      () => send({ kind: 'model', model: id, status: downloadStatus(id) }),
      (url) => net.fetch(url),
      spec
    )
    models.set(spec, m)
  }
  return m
}

const downloadModels = (id: DownloadId): VoiceModel[] => DOWNLOADS[id].map((spec) => getModel(spec))
const downloadStatus = (id: DownloadId): VoiceModelStatus => statusOfAll(downloadModels(id))

function getSpeech(): SpeechInput {
  const part = (spec: ModelSpec): { dir: string; ready(): boolean } => ({
    dir: getModel(spec).dir,
    ready: () => getModel(spec).status().state === 'ready'
  })
  speech ??= new SpeechInput({
    asr: part(PARAKEET),
    kws: part(WAKE_MODEL),
    // Parakeet holds a lot of memory, so it is dropped when idle; the wake word's small model stays while it is on.
    asrClient: new RecognizerClient('Speech recognition', 5 * 60_000),
    wakeClient: new RecognizerClient('Wake word', 0),
    dataDir: modelRoot(),
    onWake: () => send({ kind: 'wake' }),
    onError: (message) => send({ kind: 'wake-error', message })
  })
  return speech
}

function setMicLight(light: MicLight): void {
  if (light === micLight) return
  micLight = light
  send({ kind: 'mic', light })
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
async function speak(text: string, character: unknown): Promise<void> {
  stopSpeaking()
  const mine = request
  // Looking up a pack reads the disk, so a newer request or a stop may arrive meanwhile.
  const profile = (await characterVoice(character))?.profile
  if (mine !== request) return
  if (profile && getModel().status().state === 'ready') {
    try {
      // The audio is played by the voice host, so it has to be running.
      await getHost().start()
      if (mine !== request) return
      await getNeural().speak(text, profile.neural)
      return
    } catch (e) {
      console.warn('Natural voice failed, using Windows speech:', e instanceof Error ? e.message : e)
    }
  }
  if (mine === request) await getHost().speak(text, profile)
}

export function registerVoiceIpc(): void {
  ipcMain.handle(IPC.voiceWarm, async () => {
    if (getSpeech().engine() === 'parakeet') await getSpeech().warm()
    else await getHost().start()
  })
  ipcMain.handle(IPC.voiceEngine, () => getSpeech().engine())
  ipcMain.handle(IPC.voiceTranscribe, (_e, samples: unknown) => {
    // An empty recording is not an error, just nothing heard.
    if (samples instanceof Float32Array && samples.length === 0) return ''
    if (!isAudioChunk(samples)) throw new Error('Invalid audio')
    return getSpeech().transcribe(samples)
  })
  ipcMain.handle(IPC.voiceWakeStart, async (_e, character: unknown) => {
    await getSpeech().startWake(String(character), async () => {
      const voice = await characterVoice(character)
      if (!voice) throw new Error('Unknown character')
      if (!voice.keywords.length) throw new Error('This character has no wake phrase.')
      return voice.keywords
    })
  })
  ipcMain.on(IPC.voiceWakeAudio, (_e, samples: unknown) => {
    if (isAudioChunk(samples)) speech?.wakeAudio(samples)
  })
  ipcMain.handle(IPC.voiceWakeStop, () => speech?.stopWake())
  ipcMain.on(IPC.voiceMicSet, (_e, light: unknown) => {
    if (isMicLight(light)) setMicLight(light)
  })
  ipcMain.handle(IPC.voiceMicGet, () => micLight)
  ipcMain.handle(IPC.voiceListenStart, () => getHost().startListening())
  ipcMain.handle(IPC.voiceListenStop, () => getHost().stopListening())
  ipcMain.handle(IPC.voiceSpeak, async (_e, text: unknown, character: unknown) => {
    if (typeof text !== 'string' || !text.trim()) return
    await speak(text.slice(0, MAX_SPOKEN_CHARS * 2), character)
  })
  ipcMain.handle(IPC.voiceStopSpeak, () => stopSpeaking())
  ipcMain.handle(IPC.voiceModelStatus, (_e, id: unknown) => downloadStatus(downloadId(id)))
  // Progress arrives as `model` voice events.
  ipcMain.handle(IPC.voiceModelInstall, (_e, id: unknown) => void installAll(downloadModels(downloadId(id))))
}

export function shutdownVoice(): void {
  neural?.stop()
  synthClient.stop()
  speech?.shutdown()
  host?.shutdown()
  host = null
}
