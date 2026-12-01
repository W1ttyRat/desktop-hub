// Cloud voices (Fish Audio): the built-in choices per character, the user's own voices, and pure helpers for both.
import { VOICE_CHARACTERS, type VoiceCharacter } from './voice'

export interface CloudVoice {
  /** Stable key stored in settings. */
  id: string
  label: string
  /** The Fish Audio voice model id. */
  fishId: string
}

/** Voices offered for each character, first one is the default. Labels stay neutral on purpose. */
export const CLOUD_PRESETS: Record<VoiceCharacter, readonly CloudVoice[]> = {
  shard: [{ id: 'shard-1', label: 'Cool and dry', fishId: '3efb0a552aa345758bd51b6a4b5e5d80' }],
  volt: [
    { id: 'volt-1', label: 'Bright and playful', fishId: 'da7422f8a7a1489dbec526052933f334' },
    { id: 'volt-2', label: 'Sweet and clear', fishId: '83c19893c4974594839bd2d101b1fd66' }
  ],
  nyx: [
    { id: 'nyx-1', label: 'Calm and smooth', fishId: '7e9fe06681074145b0227d3685b3b570' },
    { id: 'nyx-2', label: 'Soft and gentle', fishId: '296bdc0d4f6e413d930c9fd54e16a2ec' }
  ]
}

/** A style tag put in front of every line so each character keeps her mood (Fish reads `[tags]` in the text). */
export const CLOUD_STYLE: Record<VoiceCharacter, string> = {
  shard: '[cool, dry, slightly smug]',
  volt: '[bright, energetic, quick]',
  nyx: '[flat, calm, quiet]'
}

export interface CloudSettings {
  enabled: boolean
  /** Voices the user added: a Fish voice id or an uploaded file, available to every character. */
  customs: CloudVoice[]
  /** Chosen voice id per character; missing = the first preset. */
  choice: Partial<Record<VoiceCharacter, string>>
}

export const DEFAULT_CLOUD: CloudSettings = { enabled: false, customs: [], choice: {} }

export const MAX_CUSTOM_VOICES = 20
const FISH_ID = /^[0-9a-f]{32}$/i

/** A voice id from a bare id or a fish.audio model link; null when it is neither. */
export function parseFishId(input: string): string | null {
  const t = input.trim()
  if (FISH_ID.test(t)) return t.toLowerCase()
  const m = /^https:\/\/(?:www\.)?fish\.audio\/(?:[a-z-]+\/)*(?:m|model)\/([0-9a-f]{32})\/?(?:[?#].*)?$/i.exec(t)
  return m ? m[1].toLowerCase() : null
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Stored settings are untrusted: keep only well-formed parts. */
export function sanitizeCloud(raw: unknown): CloudSettings {
  if (!isRecord(raw)) return { ...DEFAULT_CLOUD, customs: [], choice: {} }
  const customs: CloudVoice[] = []
  if (Array.isArray(raw.customs)) {
    for (const c of raw.customs) {
      if (!isRecord(c) || typeof c.id !== 'string' || typeof c.label !== 'string' || typeof c.fishId !== 'string') continue
      if (!FISH_ID.test(c.fishId) || !c.id || customs.some((x) => x.id === c.id)) continue
      customs.push({ id: c.id.slice(0, 40), label: c.label.trim().slice(0, 40) || 'My voice', fishId: c.fishId.toLowerCase() })
      if (customs.length >= MAX_CUSTOM_VOICES) break
    }
  }
  const choice: CloudSettings['choice'] = {}
  if (isRecord(raw.choice)) {
    for (const c of VOICE_CHARACTERS) {
      const v = raw.choice[c]
      if (typeof v === 'string' && voicesFor(c, customs).some((x) => x.id === v)) choice[c] = v
    }
  }
  return { enabled: raw.enabled === true, customs, choice }
}

/** The built-in voices for a character followed by the user's own. */
export const voicesFor = (character: VoiceCharacter, customs: readonly CloudVoice[]): CloudVoice[] => [...CLOUD_PRESETS[character], ...customs]

/** The voice a character speaks with in the cloud, or null when cloud voices are off. */
export function selectedCloudVoice(s: CloudSettings, character: VoiceCharacter): CloudVoice | null {
  if (!s.enabled) return null
  const all = voicesFor(character, s.customs)
  return all.find((v) => v.id === s.choice[character]) ?? all[0] ?? null
}

/** The line to send: the character's style tag, then the text (unless the text already starts with a tag). */
export const styledLine = (character: VoiceCharacter, text: string): string => (text.trimStart().startsWith('[') ? text : `${CLOUD_STYLE[character]} ${text}`)

/** Samples of a 16-bit PCM WAV; a streamed file may claim a huge data size, so it is cut to what is there. */
export function wavSamples(buf: Uint8Array): { samples: Float32Array; sampleRate: number } {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const tag = (at: number): string => String.fromCharCode(...buf.subarray(at, at + 4))
  if (buf.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file')
  let channels = 0
  let sampleRate = 0
  let bits = 0
  for (let at = 12; at + 8 <= buf.length; ) {
    const size = view.getUint32(at + 4, true)
    if (tag(at) === 'fmt ' && at + 24 <= buf.length) {
      channels = view.getUint16(at + 10, true)
      sampleRate = view.getUint32(at + 12, true)
      bits = view.getUint16(at + 22, true)
    } else if (tag(at) === 'data') {
      if (bits !== 16 || !channels || !sampleRate) throw new Error('Unsupported WAV format')
      const start = at + 8
      const frames = Math.floor(Math.min(size, buf.length - start) / (2 * channels))
      const samples = new Float32Array(frames)
      for (let i = 0; i < frames; i++) samples[i] = view.getInt16(start + i * 2 * channels, true) / 32768
      return { samples, sampleRate }
    }
    at += 8 + size + (size % 2)
  }
  throw new Error('WAV has no audio')
}
