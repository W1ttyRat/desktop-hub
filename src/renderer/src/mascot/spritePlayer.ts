import manifestJson from '../../../../resources/mascot/manifest.json'
import gazeJson from '../../../../resources/mascot/illustrated/gaze.json'
import type { FrameEyes } from '@shared/aigaze'
import { recolorPixel, recolorSmooth, themeId, type ThemeKeys } from '@shared/recolor'
import { CELL, LAZY_RELEASE_S, clipMotion, illustratedReady, OVERLAY_AT, STYLE_DIV, drawScale, frameAt, type ArtStyle, type ClipDef, type ClipName, type SpriteManifest } from '@shared/sprites'

/**
 * Phase 33: loads the baked strips (resources/mascot) and draws frames. Per style a `StripSet` holds the decoded
 * strips; Smooth strips are recoloured through their tint mask and Pixel strips by palette swap, once per theme
 * (cached). Lazy clips are released after `LAZY_RELEASE_S` unused. Hit-test masks are built once per clip at load.
 */
const manifest = manifestJson as unknown as SpriteManifest
const DEFS = new Map<ClipName, ClipDef>(manifest.clips.map((c) => [c.name, c]))
const urls = import.meta.glob('../../../../resources/mascot/**/*.png', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>

const HIT_DIV = 8

/** Clips packed for the Illustrated style (phase 35); everything else is drawn from Smooth. */
const packedIllustrated = new Set(
  Object.keys(import.meta.glob('../../../../resources/mascot/illustrated/*.png', { query: '?url', import: 'default' }))
    .map((k) => /\/([^/]+)\.png$/.exec(k)?.[1] ?? '')
    .filter((n) => n && !n.includes('.')) // plain clip names only (not .mask / .iris / .eyeclip layers)
)
/** Eyes-only gaze (phase 36): per clip and frame, the box the irises move in; null = no open eyes in that frame. */
const GAZE = gazeJson as unknown as Record<string, FrameEyes[]>
/** Iris travel in cell px at full look (x, y). */
const GAZE_RANGE = { x: 3, y: 2 }
export const illustratedAvailable = (): boolean => illustratedReady(packedIllustrated)

interface Loaded {
  def: ClipDef
  base: ImageData
  mask: ImageData | null
  themed: { id: string; canvas: HTMLCanvasElement } | null
  /** Per frame, (cell / HIT_DIV) alpha bits. */
  hit: Uint8Array
  hitW: number
  hitH: number
  lastUsed: number
  /** Illustrated style: this clip is not packed, so it is the Smooth drawing (its face overlays still match). */
  fallback: boolean
  /** Illustrated: the iris layer (own tint mask) and the eye-opening clip, for gaze. */
  eyes: { iris: Loaded; clip: HTMLCanvasElement } | null
}

async function loadImage(style: ArtStyle, file: string): Promise<ImageData> {
  const key = Object.keys(urls).find((k) => k.endsWith(`/mascot/${style}/${file}`))
  if (!key) throw new Error(`missing sprite ${style}/${file}`)
  const img = new Image()
  img.src = await urls[key]()
  await img.decode()
  const cv = document.createElement('canvas')
  cv.width = img.naturalWidth
  cv.height = img.naturalHeight
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no 2d context')
  ctx.drawImage(img, 0, 0)
  return ctx.getImageData(0, 0, cv.width, cv.height)
}

/** Which (frame, x, y) of a strip is opaque, at 1/HIT_DIV resolution. */
function buildHit(base: ImageData, frames: number): { bits: Uint8Array; w: number; h: number } {
  const cw = base.width / frames
  const w = Math.ceil(cw / HIT_DIV)
  const h = Math.ceil(base.height / HIT_DIV)
  const bits = new Uint8Array(frames * w * h)
  for (let f = 0; f < frames; f++)
    for (let y = 0; y < base.height; y++)
      for (let x = 0; x < cw; x++) {
        if (base.data[(y * base.width + f * cw + x) * 4 + 3] > 40) bits[f * w * h + Math.floor(y / HIT_DIV) * w + Math.floor(x / HIT_DIV)] = 1
      }
  return { bits, w, h }
}

export class StripSet {
  private clips = new Map<ClipName, Loaded>()
  private loading = new Set<ClipName>()
  constructor(readonly style: ArtStyle) {}

  /** The clip if loaded (marks it used); otherwise starts loading it and returns null. */
  get(name: ClipName, now: number): Loaded | null {
    const c = this.clips.get(name)
    if (c) {
      c.lastUsed = now
      return c
    }
    if (!this.loading.has(name)) {
      this.loading.add(name)
      void this.load(name, now)
    }
    return null
  }

  private async load(name: ClipName, now: number): Promise<void> {
    try {
      const def = DEFS.get(name)
      if (!def) return
      const fallback = this.style === 'illustrated' && !packedIllustrated.has(name)
      const dir: ArtStyle = fallback ? 'smooth' : this.style
      const base = await loadImage(dir, `${name}.png`)
      const mask = dir !== 'pixel' ? await loadImage(dir, `${name}.mask.png`) : null
      const hit = def.kind === 'body' ? buildHit(base, def.frames) : { bits: new Uint8Array(0), w: 0, h: 0 }
      const gz = this.style === 'illustrated' && !fallback && GAZE[name]?.some((f) => f)
      const eyes = gz ? await this.loadEyes(def, name, now) : null
      this.clips.set(name, { def, base, mask, themed: null, hit: hit.bits, hitW: hit.w, hitH: hit.h, lastUsed: now, fallback, eyes })
    } catch (e) {
      console.warn('[mascot] sprite load failed', name, e)
    } finally {
      this.loading.delete(name)
    }
  }

  private async loadEyes(def: ClipDef, name: ClipName, now: number): Promise<Loaded['eyes']> {
    try {
      const [base, mask, clip] = await Promise.all([loadImage('illustrated', `${name}.iris.png`), loadImage('illustrated', `${name}.iris.mask.png`), loadImage('illustrated', `${name}.eyeclip.png`)])
      const cv = document.createElement('canvas')
      cv.width = clip.width
      cv.height = clip.height
      cv.getContext('2d')?.putImageData(clip, 0, 0)
      const iris: Loaded = { def, base, mask, themed: null, hit: new Uint8Array(0), hitW: 0, hitH: 0, lastUsed: now, fallback: false, eyes: null }
      return { iris, clip: cv }
    } catch (e) {
      console.warn('[mascot] gaze layers failed', name, e)
      return null
    }
  }

  /** The strip recoloured for `theme` (built once per theme, then cached). */
  canvas(c: Loaded, theme: ThemeKeys): HTMLCanvasElement {
    const id = themeId(theme)
    if (c.themed?.id === id) return c.themed.canvas
    const copy = new ImageData(new Uint8ClampedArray(c.base.data), c.base.width, c.base.height)
    if (c.mask) recolorSmooth(copy.data, c.mask.data, theme)
    else recolorPixel(copy.data, manifest.palette, theme)
    const cv = c.themed?.canvas ?? document.createElement('canvas')
    cv.width = copy.width
    cv.height = copy.height
    cv.getContext('2d')?.putImageData(copy, 0, 0)
    c.themed = { id, canvas: cv }
    return cv
  }

  /** Drops lazy clips not used for `LAZY_RELEASE_S`. */
  release(now: number): void {
    for (const [n, c] of this.clips) if (c.def.lazy && now - c.lastUsed > LAZY_RELEASE_S) this.clips.delete(n)
  }
}

const sets: Partial<Record<ArtStyle, StripSet>> = {}
export const stripSet = (style: ArtStyle): StripSet => (sets[style] ??= new StripSet(style))

/** Where the last body frame was drawn, for the pet's pixel hit-test (canvas px, before mirroring). */
interface HitState {
  c: Loaded
  style: ArtStyle
  frame: number
  dx: number
  dy: number
  k: number
}
let lastHit: HitState | null = null

/** Is canvas point (x, y) over an opaque pixel of the last drawn sprite frame? Null = nothing drawn yet. */
export function spriteHit(x: number, y: number): boolean | null {
  const h = lastHit
  if (!h) return null
  const cell = CELL[h.style]
  const sx = (x - h.dx) / h.k
  const sy = (y - h.dy) / h.k
  if (sx < 0 || sy < 0 || sx >= cell.w || sy >= cell.h) return false
  return h.c.hit[h.frame * h.c.hitW * h.c.hitH + Math.floor(sy / HIT_DIV) * h.c.hitW + Math.floor(sx / HIT_DIV)] === 1
}

export interface SpriteDraw {
  style: ArtStyle
  theme: ThemeKeys
  clip: ClipName
  frame: number
  /** Canvas size in CSS px and the figure's drawn height. */
  width: number
  size: number
  dpr: number
  now: number
  /** Blink overlay: clip + elapsed seconds, or null. */
  blink: { clip: 'blink' | 'blink_glitch'; age: number } | null
  /** Mouth overlay viseme (0..7) or null. */
  mouth: number | null
  overlays: { eyes: boolean; mouth: boolean }
  /** Smoothed look vector (-1..1); only the pupils move (Illustrated), never the body. */
  look?: { x: number; y: number }
}

let eyeTmp: HTMLCanvasElement | null = null

/** Illustrated: the iris layer shifted by the look vector, kept inside the eye opening, over the body frame just drawn. */
function drawGaze(ctx: CanvasRenderingContext2D, set: StripSet, body: Loaded, name: ClipName, frame: number, d: SpriteDraw, dx: number, dy: number, k: number): void {
  const box = GAZE[name]?.[frame]
  if (!body.eyes || !box) return
  const cell = CELL[d.style]
  const sx = frame * cell.w + box.x
  const iris = set.canvas(body.eyes.iris, d.theme)
  eyeTmp ??= document.createElement('canvas')
  const t = eyeTmp
  t.width = box.w
  t.height = box.h
  const tc = t.getContext('2d')
  if (!tc) return
  const lx = Math.max(-1, Math.min(1, d.look?.x ?? 0)) * GAZE_RANGE.x
  const ly = Math.max(-1, Math.min(1, d.look?.y ?? 0)) * GAZE_RANGE.y
  tc.clearRect(0, 0, box.w, box.h)
  tc.drawImage(iris, sx, box.y, box.w, box.h, Math.round(lx), Math.round(ly), box.w, box.h)
  tc.globalCompositeOperation = 'destination-in'
  tc.drawImage(body.eyes.clip, sx, box.y, box.w, box.h, 0, 0, box.w, box.h)
  tc.globalCompositeOperation = 'source-over'
  ctx.drawImage(t, dx + box.x * k, dy + box.y * k, box.w * k, box.h * k)
}

/** Draws one body frame and its overlays. Returns false while the clip (or the idle fallback) is still loading. */
export function drawSprite(ctx: CanvasRenderingContext2D, d: SpriteDraw, axisFrac: number, groundFrac: number): boolean {
  const set = stripSet(d.style)
  set.release(d.now)
  // Illustrated, clip not packed: keep the AI drawing (idle frames) and move the whole body instead of showing Smooth art.
  const borrowed = d.style === 'illustrated' && !packedIllustrated.has(d.clip) && DEFS.get(d.clip)?.kind === 'body'
  let body = set.get(borrowed ? 'idle' : d.clip, d.now)
  let frame = borrowed && body ? Math.floor(d.now * body.def.fps) % body.def.frames : d.frame
  if (!body) {
    body = set.get('idle', d.now)
    frame = 0
    if (!body) return false
  }
  const cell = CELL[d.style]
  const div = STYLE_DIV[d.style]
  const k = drawScale(d.style, d.size, d.dpr)
  const snap = (v: number): number => (d.style === 'pixel' ? Math.round(v * d.dpr) / d.dpr : v)
  const dx = snap(d.width * axisFrac - (body.def.anchor.x / div) * k)
  const dy = snap(d.size * groundFrac - (body.def.anchor.y / div) * k)
  ctx.imageSmoothingEnabled = d.style !== 'pixel'
  if (borrowed) {
    const m = clipMotion(d.clip, d.now)
    const fx = dx + (body.def.anchor.x / div) * k // feet point
    const fy = dy + (body.def.anchor.y / div) * k
    ctx.save()
    ctx.translate(fx + m.dx * d.size, fy + m.dy * d.size)
    ctx.rotate(m.rot)
    ctx.scale(m.sx, m.sy)
    ctx.translate(-fx, -fy)
    ctx.drawImage(set.canvas(body, d.theme), frame * cell.w, 0, cell.w, cell.h, dx, dy, cell.w * k, cell.h * k)
    drawGaze(ctx, set, body, 'idle', frame, d, dx, dy, k)
    ctx.restore()
    lastHit = { c: body, style: d.style, frame, dx, dy, k }
    return true
  }
  ctx.drawImage(set.canvas(body, d.theme), frame * cell.w, 0, cell.w, cell.h, dx, dy, cell.w * k, cell.h * k)
  if (d.style === 'illustrated' && !body.fallback) drawGaze(ctx, set, body, body.def.name, frame, d, dx, dy, k)
  lastHit = { c: body, style: d.style, frame, dx, dy, k }

  const face = body.def.faces?.[frame]
  // AI faces differ from the drawn overlays: Illustrated clips run without blink / mouth; Smooth fallbacks keep them
  if (!face || (d.style === 'illustrated' && !body.fallback)) return true
  const overlay = (name: ClipName, f: number, kind: 'eyes' | 'mouth'): void => {
    const o = set.get(name, d.now)
    if (!o) return
    const ow = o.base.width / o.def.frames
    const oh = o.base.height
    const off = OVERLAY_AT[kind]
    const c = Math.cos(face.rot)
    const s = Math.sin(face.rot)
    // face centre -> overlay centre (offset rotated with the head), in this style's px
    const px = (face.x + off.x * c - off.y * s) / div
    const py = (face.y + off.x * s + off.y * c) / div
    ctx.save()
    ctx.translate(snap(dx + px * k), snap(dy + py * k))
    if (d.style !== 'pixel') ctx.rotate(face.rot)
    ctx.drawImage(set.canvas(o, d.theme), f * ow, 0, ow, oh, (-ow / 2) * k, (-oh / 2) * k, ow * k, oh * k)
    ctx.restore()
  }
  if (d.overlays.eyes && d.blink) overlay(d.blink.clip, frameAt(DEFS.get(d.blink.clip)!, d.blink.age), 'eyes')
  if (d.overlays.mouth && d.mouth !== null) overlay('mouth', d.mouth, 'mouth')
  return true
}

/** True once the blink overlay clip has finished `age` seconds in. */
export const blinkDone = (clip: 'blink' | 'blink_glitch', age: number): boolean => {
  const c = DEFS.get(clip)!
  return age >= c.frames / c.fps
}
