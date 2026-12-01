import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, app, dialog, ipcMain, net } from 'electron'
import { IPC } from '@shared/ipc'
import type { VoiceModelStatus } from '@shared/voice/neuralSpeech'
import { isAudioChunk, isMicLight, type MicLight } from '@shared/voice/speech'
import { MAX_CUSTOM_VOICES, parseFishId, sanitizeCloud, selectedCloudVoice, styledLine, voicesFor, type CloudSettings } from '@shared/voice/cloud'
import type { CloudVoiceState } from '@shared/ipc/voice'
import { MAX_SPOKEN_CHARS, isVoiceCharacter, type DownloadId, type VoiceCharacter, type VoiceEvent } from '@shared/voice/voice'
import { characterVoice } from '../packs/packs'
import { settings } from '../store/settings'
import { fishCreateVoice, fishSynth, hasFishKey, setFishKey } from './fishVoice'
import { VoiceHost } from './host'
import { NeuralSpeaker } from './neuralSpeaker'
import { RecognizerClient } from './recognizer'
import { SpeechInput } from './speechInput'
import { SynthClient } from './synth'
import { KOKORO, PARAKEET, VoiceModel, WAKE_MODEL, installAll, statusOfAll, type ModelSpec } from './voiceModel'

let host: VoiceHost | null = null
let neural: NeuralSpeaker | null = null
let cloud: NeuralSpeaker<{ fishId: string; character: VoiceCharacter }> | null = null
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

function getCloud(): NeuralSpeaker<{ fishId: string; character: VoiceCharacter }> {
  cloud ??= new NeuralSpeaker({
    // Each chunk carries the character's style tag, so the mood holds for the whole reply.
    synth: (text, v, wavPath) => fishSynth(styledLine(v.character, text), v.fishId, wavPath),
    play: (path) => getHost().play(path),
    stopPlayback: () => host?.stopSpeaking(),
    remove: (path) => void rm(path, { force: true }).catch(() => {}),
    emit: send,
    tmpDir: app.getPath('temp')
  })
  return cloud
}

const cloudSettings = (): CloudSettings => sanitizeCloud(settings().get('cloudVoice'))
const cloudState = (): CloudVoiceState => ({ settings: cloudSettings(), hasKey: hasFishKey() })
const saveCloud = (s: CloudSettings): CloudVoiceState => {
  settings().set('cloudVoice', s)
  return cloudState()
}

function stopSpeaking(): void {
  request++
  neural?.stop()
  cloud?.stop()
  host?.stopSpeaking()
}

/** The character's natural voice when it is installed; Windows speech otherwise, or when it fails. */
async function speak(text: string, character: unknown): Promise<void> {
  stopSpeaking()
  const mine = request
  // Looking up a pack reads the disk, so a newer request or a stop may arrive meanwhile.
  const profile = (await characterVoice(character))?.profile
  if (mine !== request) return
  // The cloud voice comes first when it is on, has a key and the character is one of the built-in three.
  const pick = isVoiceCharacter(character) && hasFishKey() ? selectedCloudVoice(cloudSettings(), character) : null
  if (pick && isVoiceCharacter(character)) {
    try {
      await getHost().start()
      if (mine !== request) return
      await getCloud().speak(text, { fishId: pick.fishId, character })
      return
    } catch (e) {
      console.warn('Cloud voice failed, using the next one:', e instanceof Error ? e.message : e)
    }
  }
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
  registerCloudIpc()
  ipcMain.handle(IPC.voiceModelStatus, (_e, id: unknown) => downloadStatus(downloadId(id)))
  // Progress arrives as `model` voice events.
  ipcMain.handle(IPC.voiceModelInstall, (_e, id: unknown) => void installAll(downloadModels(downloadId(id))))
}

const label = (v: unknown): string => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : 'My voice')

function addCustom(s: CloudSettings, name: unknown, fishId: string): CloudVoiceState {
  if (s.customs.length >= MAX_CUSTOM_VOICES) throw new Error(`At most ${MAX_CUSTOM_VOICES} own voices.`)
  const id = `custom-${Date.now().toString(36)}`
  return saveCloud({ ...s, customs: [...s.customs, { id, label: label(name), fishId }] })
}

function registerCloudIpc(): void {
  ipcMain.handle(IPC.voiceCloudGet, () => cloudState())
  ipcMain.handle(IPC.voiceCloudSetEnabled, (_e, on: unknown) => saveCloud({ ...cloudSettings(), enabled: on === true }))
  ipcMain.handle(IPC.voiceCloudChoose, (_e, character: unknown, id: unknown) => {
    const s = cloudSettings()
    if (!isVoiceCharacter(character) || typeof id !== 'string' || !voicesFor(character, s.customs).some((v) => v.id === id)) throw new Error('Unknown voice')
    return saveCloud({ ...s, choice: { ...s.choice, [character]: id } })
  })
  ipcMain.handle(IPC.voiceCloudSetKey, (_e, key: unknown) => {
    setFishKey(typeof key === 'string' ? key : null)
    return cloudState()
  })
  ipcMain.handle(IPC.voiceCloudAddById, (_e, name: unknown, input: unknown) => {
    const fishId = typeof input === 'string' ? parseFishId(input) : null
    if (!fishId) throw new Error('Paste a Fish Audio voice id or its fish.audio link.')
    return addCustom(cloudSettings(), name, fishId)
  })
  ipcMain.handle(IPC.voiceCloudAddFromFile, async (_e, name: unknown, transcript: unknown) => {
    if (!hasFishKey()) throw new Error('Save your Fish Audio key first.')
    const win = BrowserWindow.getFocusedWindow()
    const opts = { title: 'Choose a recording of the voice', properties: ['openFile' as const], filters: [{ name: 'Audio', extensions: ['wav', 'mp3', 'm4a', 'flac', 'ogg'] }] }
    const picked = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (picked.canceled || !picked.filePaths[0]) return null
    const fishId = await fishCreateVoice(picked.filePaths[0], label(name), typeof transcript === 'string' ? transcript.slice(0, 1000) : '')
    return addCustom(cloudSettings(), name, fishId)
  })
  ipcMain.handle(IPC.voiceCloudRemove, (_e, id: unknown) => {
    const s = cloudSettings()
    const choice = { ...s.choice }
    for (const c of Object.keys(choice) as VoiceCharacter[]) if (choice[c] === id) delete choice[c]
    return saveCloud({ ...s, customs: s.customs.filter((v) => v.id !== id), choice })
  })
}

export function shutdownVoice(): void {
  neural?.stop()
  cloud?.stop()
  synthClient.stop()
  speech?.shutdown()
  host?.shutdown()
  host = null
}
