// Fish Audio cloud voice: key storage, speech synthesis to a WAV file, and creating a voice from an uploaded recording.
import { readFile, stat, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { net, safeStorage } from 'electron'
import { mouthEnvelope } from '@shared/voice/neuralSpeech'
import { wavSamples } from '@shared/voice/cloud'
import { settings } from '../store/settings'

const API = 'https://api.fish.audio'
/** The free model: no latency guarantees, but it needs no API credit. */
const TTS_MODEL = 's2.1-pro-free'
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const SPEECH_TIMEOUT_MS = 15_000
const UPLOAD_TIMEOUT_MS = 60_000

export const hasFishKey = (): boolean => settings().get('encryptedFishKey') !== null

/** Stores (or with null/empty clears) the API key. It never leaves main. */
export function setFishKey(key: string | null): void {
  const k = key?.trim() ?? ''
  if (!k) return void settings().set('encryptedFishKey', null)
  if (k.length < 16 || /\s/.test(k)) throw new Error('That does not look like a Fish Audio API key.')
  if (!safeStorage.isEncryptionAvailable()) throw new Error('OS encryption (safeStorage) is not available.')
  settings().set('encryptedFishKey', safeStorage.encryptString(k).toString('base64'))
}

function fishKey(): string {
  const enc = settings().get('encryptedFishKey')
  if (!enc || !safeStorage.isEncryptionAvailable()) throw new Error('No Fish Audio key is saved.')
  return safeStorage.decryptString(Buffer.from(enc, 'base64'))
}

/** Turns an error response into a short readable message (the body may be anything, so only `message` is used). */
async function fail(res: Response, what: string): Promise<never> {
  let detail = ''
  try {
    const j = (await res.json()) as { message?: unknown }
    if (typeof j.message === 'string') detail = `: ${j.message.slice(0, 200)}`
  } catch {
    /* not JSON */
  }
  throw new Error(`Fish Audio ${what} failed (${res.status})${detail}`)
}

/** Renders `text` with a Fish voice into `wavPath` and returns its length and mouth shapes. */
export async function fishSynth(text: string, fishId: string, wavPath: string): Promise<{ ms: number; mouth: number[] }> {
  const res = await net.fetch(`${API}/v1/tts`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${fishKey()}`, 'Content-Type': 'application/json', model: TTS_MODEL },
    body: JSON.stringify({ text, reference_id: fishId, format: 'wav', latency: 'normal' }),
    // A hung request must fail so the next voice can speak.
    signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS)
  })
  if (!res.ok) return fail(res, 'speech')
  const bytes = new Uint8Array(await res.arrayBuffer())
  const { samples, sampleRate } = wavSamples(bytes)
  await writeFile(wavPath, bytes)
  return { ms: Math.round((samples.length / sampleRate) * 1000), mouth: mouthEnvelope(samples, sampleRate) }
}

/** Creates a private Fish voice from a recording (10 to 30 seconds of clean speech works best) and returns its id. */
export async function fishCreateVoice(file: string, title: string, transcript: string): Promise<string> {
  const { size } = await stat(file)
  if (size > MAX_UPLOAD_BYTES) throw new Error('That recording is too big (20 MB at most).')
  const form = new FormData()
  form.set('type', 'tts')
  form.set('title', title)
  form.set('train_mode', 'fast')
  form.set('visibility', 'private')
  form.set('enhance_audio_quality', 'true')
  if (transcript.trim()) form.set('texts', transcript.trim())
  form.set('voices', new Blob([await readFile(file)]), basename(file))
  const res = await net.fetch(`${API}/model`, { method: 'POST', headers: { Authorization: `Bearer ${fishKey()}` },
    body: form,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS)
  })
  if (!res.ok) return fail(res, 'voice upload')
  const id = ((await res.json()) as { _id?: unknown })._id
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/i.test(id)) throw new Error('Fish Audio did not return a voice id.')
  return id.toLowerCase()
}

