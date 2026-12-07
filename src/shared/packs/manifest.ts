// Character pack format (`character.json` plus Live2D model files): types, validation and ids. Pure and tested.
// A pack is data only: nothing in it is ever executed.
import type { VoiceProfile } from '../voice/voice'
import { DEFAULT_GAINS, type RigGains } from '../mascot/live2d'

export const PACK_FORMAT = 1
export const MANIFEST_NAME = 'character.json'
export const SIGNATURE_EFFECTS = ['crystals', 'arcs', 'halo', 'none'] as const
export type SignatureEffect = (typeof SIGNATURE_EFFECTS)[number]

export const MAX_NAME_CHARS = 40
export const MAX_PERSONA_CHARS = 600
export const MAX_FILE_BYTES = 20 * 1024 * 1024
export const MAX_PACK_BYTES = 60 * 1024 * 1024
export const MAX_PACK_ENTRIES = 100
const MAX_TEXTURES = 8
const MAX_WAKE_LINES = 6
/** Data, pictures and notes. Anything else (scripts, programs, pages) makes the pack invalid. */
const ALLOWED_EXT = ['json', 'moc3', 'png', 'txt', 'md']

export type PackId = `pack:${string}`
export const isPackId = (v: unknown): v is PackId => typeof v === 'string' && /^pack:[a-z0-9-]{1,48}$/.test(v)
export const packSlug = (id: PackId): string => id.slice('pack:'.length)

export interface PackWake {
  /** Shown to the user, e.g. "Hey Volt". */
  phrase: string
  /** The spotter's keyword lines (BPE tokens). */
  keywords: string[]
}

export interface PackVoice extends VoiceProfile {
  wake?: PackWake
}

export interface PackModel {
  moc: string
  textures: string[]
}

export interface PackSeat {
  /** The art row that rests on the edge, model px. */
  y: number
  /** Figure height as a fraction of the canvas height. */
  height: number
}

export interface PackMotion {
  /** The model has Volt's arm, blush, brow, tear and lean parameters (ids in `docs/live2d-pet-workflow.md`). */
  arms?: boolean
  /** Leg swing, 0..1. */
  walk: number
  run: number
  /** Front hair bobs with nods, or swings with turns. */
  frontHair: 'nod' | 'swing'
  gains: RigGains
}

export interface PackManifest {
  format: typeof PACK_FORMAT
  name: string
  persona: string
  voice: PackVoice
  motion: PackMotion
  /** Motion and expression mapping: the hub's parameter name -> this model's parameter id. Unlisted names are kept. */
  parameters: Record<string, string>
  signature: SignatureEffect
  /** The models have a halo (the highest art mesh), which the halo effect then follows. */
  halo: boolean
  /** Picture for the character picker. */
  portrait?: string
  models: { stand: PackModel; walk?: PackModel; sit?: PackModel & { seat: PackSeat } }
}

export type PackPose = keyof PackManifest['models']
export const isPackPose = (v: unknown): v is PackPose => v === 'stand' || v === 'walk' || v === 'sit'

/** What the renderer knows about an installed pack. */
export interface PackInfo {
  id: PackId
  manifest: PackManifest
  /** The portrait as a data URL, or null. */
  portrait: string | null
}

/** An invalid pack; `problems` are plain sentences for the user. */
export class PackError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'))
    this.name = 'PackError'
  }
}

/** A relative path inside the pack, with forward slashes and no way out of it. */
export function isSafePath(p: string): boolean {
  if (!p || p.length > 200 || /[\\:*?"<>|\u0000-\u001f]/.test(p)) return false
  return p.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}

export const extensionOf = (p: string): string => /\.([a-z0-9]+)$/i.exec(p)?.[1].toLowerCase() ?? ''
export const isAllowedFile = (p: string): boolean => ALLOWED_EXT.includes(extensionOf(p))

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

class Reader {
  readonly problems: string[] = []
  fail(message: string): void {
    this.problems.push(message)
  }
  obj(v: unknown, at: string): Obj {
    if (isObj(v)) return v
    this.fail(`"${at}" must be an object`)
    return {}
  }
  text(v: unknown, at: string, max: number): string {
    if (typeof v === 'string' && v.trim() && v.trim().length <= max) return v.trim()
    this.fail(`"${at}" must be text of 1 to ${max} characters`)
    return ''
  }
  num(v: unknown, at: string, lo: number, hi: number, fallback?: number): number {
    if (v === undefined && fallback !== undefined) return fallback
    if (typeof v === 'number' && v >= lo && v <= hi) return v
    this.fail(`"${at}" must be a number from ${lo} to ${hi}`)
    return fallback ?? lo
  }
  file(v: unknown, at: string, ext: string): string {
    if (typeof v === 'string' && isSafePath(v) && extensionOf(v) === ext) return v
    this.fail(`"${at}" must be the relative path of a .${ext} file in the pack`)
    return ''
  }
  list(v: unknown, at: string, max: number): unknown[] {
    if (Array.isArray(v) && v.length >= 1 && v.length <= max) return v
    this.fail(`"${at}" must be a list of 1 to ${max} entries`)
    return []
  }
}

function readModel(r: Reader, v: unknown, at: string): PackModel {
  const o = r.obj(v, at)
  return {
    moc: r.file(o.moc, `${at}.moc`, 'moc3'),
    textures: r.list(o.textures, `${at}.textures`, MAX_TEXTURES).map((t, i) => r.file(t, `${at}.textures[${i}]`, 'png'))
  }
}

function readVoice(r: Reader, v: unknown): PackVoice {
  const o = r.obj(v, 'voice')
  const neural = r.obj(o.neural, 'voice.neural')
  const voices = o.voices === undefined ? [] : Array.isArray(o.voices) ? o.voices : null
  if (!voices || voices.length > 10 || !voices.every((x) => typeof x === 'string' && x.length <= 80)) r.fail('"voice.voices" must be a list of up to 10 voice names')
  const out: PackVoice = {
    neural: { sid: Math.round(r.num(neural.sid, 'voice.neural.sid', 0, 52)), speed: r.num(neural.speed, 'voice.neural.speed', 0.5, 2) },
    voices: (voices ?? []) as string[],
    pitch: r.num(o.pitch, 'voice.pitch', -50, 50, 0),
    rate: r.num(o.rate, 'voice.rate', -50, 100, 0),
    volume: r.num(o.volume, 'voice.volume', 0, 100, 100)
  }
  if (o.wake !== undefined) {
    const w = r.obj(o.wake, 'voice.wake')
    const keywords = r.list(w.keywords, 'voice.wake.keywords', MAX_WAKE_LINES)
    if (!keywords.every((k) => typeof k === 'string' && /^[▁A-Z' ]{1,80}$/.test(k))) r.fail('"voice.wake.keywords" must be token lines of capital letters')
    out.wake = { phrase: r.text(w.phrase, 'voice.wake.phrase', MAX_NAME_CHARS + 4), keywords: keywords as string[] }
  }
  return out
}

const GAIN_LIMITS: Record<keyof RigGains, number> = { angleX: 30, angleY: 30, angleZ: 30, sway: 10, bodyZ: 10, bodySway: 10, droop: 1, dip: 30 }

function readMotion(r: Reader, v: unknown): PackMotion {
  const o = v === undefined ? {} : r.obj(v, 'motion')
  const g = o.gains === undefined ? {} : r.obj(o.gains, 'motion.gains')
  const gains = { ...DEFAULT_GAINS }
  for (const key of Object.keys(GAIN_LIMITS) as (keyof RigGains)[]) gains[key] = r.num(g[key], `motion.gains.${key}`, 0, GAIN_LIMITS[key], DEFAULT_GAINS[key])
  const frontHair = o.frontHair ?? 'swing'
  if (frontHair !== 'nod' && frontHair !== 'swing') r.fail('"motion.frontHair" must be "nod" or "swing"')
  return {
    walk: r.num(o.walk, 'motion.walk', 0, 1, 0.6),
    run: r.num(o.run, 'motion.run', 0, 1, 0.9),
    frontHair: frontHair === 'nod' ? 'nod' : 'swing',
    gains,
    ...(o.arms === true ? { arms: true } : {})
  }
}

function readParameters(r: Reader, v: unknown): Record<string, string> {
  if (v === undefined) return {}
  const entries = Object.entries(r.obj(v, 'parameters'))
  const id = /^[A-Za-z0-9_]{1,64}$/
  if (entries.length > 80 || !entries.every(([k, to]) => id.test(k) && typeof to === 'string' && id.test(to))) {
    r.fail('"parameters" must map parameter names to parameter ids')
    return {}
  }
  return Object.fromEntries(entries) as Record<string, string>
}

/** Checks a parsed `character.json`. Unknown keys are ignored. Throws `PackError` listing every problem. */
export function parseManifest(raw: unknown): PackManifest {
  if (!isObj(raw)) throw new PackError([`${MANIFEST_NAME} must hold a JSON object`])
  if (raw.format !== PACK_FORMAT) throw new PackError([`"format" must be ${PACK_FORMAT}; this pack may be made for another version`])
  const r = new Reader()
  const signature = (raw.signature ?? 'none') as SignatureEffect
  if (!SIGNATURE_EFFECTS.includes(signature)) r.fail(`"signature" must be one of: ${SIGNATURE_EFFECTS.join(', ')}`)
  const models = r.obj(raw.models, 'models')
  const out: PackManifest = {
    format: PACK_FORMAT,
    name: r.text(raw.name, 'name', MAX_NAME_CHARS),
    persona: r.text(raw.persona, 'persona', MAX_PERSONA_CHARS),
    voice: readVoice(r, raw.voice),
    motion: readMotion(r, raw.motion),
    parameters: readParameters(r, raw.parameters),
    signature,
    halo: raw.halo === true,
    models: { stand: readModel(r, models.stand, 'models.stand') }
  }
  if (raw.portrait !== undefined) out.portrait = r.file(raw.portrait, 'portrait', 'png')
  if (models.walk !== undefined) out.models.walk = readModel(r, models.walk, 'models.walk')
  if (models.sit !== undefined) {
    const sit = readModel(r, models.sit, 'models.sit')
    const seat = r.obj(r.obj(models.sit, 'models.sit').seat, 'models.sit.seat')
    out.models.sit = { ...sit, seat: { y: r.num(seat.y, 'models.sit.seat.y', 0, 100_000), height: r.num(seat.height, 'models.sit.seat.height', 0.1, 1) } }
  }
  if (r.problems.length) throw new PackError(r.problems)
  return out
}

/** The files a manifest points at, each once. */
export function referencedFiles(m: PackManifest): string[] {
  const models = [m.models.stand, m.models.walk, m.models.sit].flatMap((x) => (x ? [x.moc, ...x.textures] : []))
  return [...new Set(m.portrait ? [m.portrait, ...models] : models)]
}

const startsWith = (data: Uint8Array, magic: readonly number[]): boolean => magic.every((b, i) => data[i] === b)
const MAGIC: Record<string, readonly number[]> = { moc3: [0x4d, 0x4f, 0x43, 0x33], png: [0x89, 0x50, 0x4e, 0x47] }

/** Checks the content of one referenced file; returns the problem or null. */
export function fileProblem(path: string, data: Uint8Array): string | null {
  const magic = MAGIC[extensionOf(path)]
  return magic && !startsWith(data, magic) ? `"${path}" is not a real .${extensionOf(path)} file` : null
}

/** The folder name for a pack called `name`, not one of `taken`. */
export function slugFor(name: string, taken: readonly string[]): string {
  const base =
    name
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 40)
      .replace(/^-+|-+$/g, '') || 'character'
  let slug = base
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`
  return slug
}

/** `name`, numbered when another character already has it. */
export function freeName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((t) => t.toLowerCase()))
  let out = name
  for (let n = 2; used.has(out.toLowerCase()); n++) out = `${name.slice(0, MAX_NAME_CHARS - 4)} ${n}`
  return out
}
