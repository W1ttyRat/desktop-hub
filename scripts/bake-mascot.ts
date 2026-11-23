/**
 * Phase 33: bakes the Shard sprite strips. `npm run bake:mascot`.
 *
 * Renders every clip of `CLIP_SPECS` with @napi-rs/canvas into `resources/mascot/<style>/<clip>.png` (one horizontal
 * strip of equal cells), a tint mask `<clip>.mask.png` next to each Smooth strip, and `resources/mascot/manifest.json`.
 * Pixel = the same drawing at a quarter size, alpha-thresholded, snapped to `PIXEL_PALETTE` plus a 1 px ink outline.
 * Deterministic: no randomness except a seeded PRNG for the glitch bands, no clock; same input gives the same bytes.
 * Relative imports only (this file runs under tsx, outside the Vite aliases).
 */
import { createCanvas, ImageData, type Canvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rigFor, lerpRig, type Rig } from '../src/shared/rig'
import type { Pose } from '../src/shared/pose'
import { PIXEL_PALETTE, quantizeFrame } from '../src/shared/pixelart'
import {
  AXIS_FRAC,
  drawEyeOverlay,
  drawMouthOverlay,
  drawShard,
  UNIT_FRAC,
  type Ctx2D,
  type DrawMode,
  type ShardPose
} from '../src/renderer/src/mascot/art/drawShard'
import { CELL, CLIP_SPECS, OVERLAY_AT, OVERLAY_CELL, STYLE_DIV, type ArtStyle, type ClipDef, type ClipSpec, type FaceAnchor, type SpriteManifest } from '../src/shared/sprites'
import { GROUND } from '../src/shared/rig'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'resources', 'mascot')

const TAU = Math.PI * 2
/** Mouth openness per viseme index (see drawShardGirl's old table). */
const MOUTH_OPEN = [0, 0.25, 0.6, 0.9, 0.45, 0.7, 0.35, 0.8]

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PERIOD: Partial<Record<Pose, number>> = {
  walk: TAU / 7,
  wave: TAU / 4.5,
  surprised: Math.PI / 8,
  stretch: TAU / 2.2,
  sleep: TAU / 0.8,
  perch: TAU / 1.8,
  perch_music: TAU,
  dangle: TAU / 9,
  tossed: TAU / 9,
  dance: TAU / 2.5
}
const BREATHING: readonly Pose[] = ['stand', 'sit', 'think', 'sleep', 'perch', 'laydown_sleep']

/** The pose of frame `i` of `n` of a body clip; every loop closes seamlessly. */
function bodyPose(spec: ClipSpec, i: number, n: number): ShardPose {
  const pose = spec.pose ?? 'stand'
  const phi = (i / n) * TAU
  const t = (i / n) * (PERIOD[pose] ?? TAU / 1.6)
  let rig: Rig = rigFor(pose, t)
  if (BREATHING.includes(pose)) {
    const d = Math.sin(phi) - Math.sin(t * 1.6)
    rig = { ...rig, coat: Math.sin(phi) * 0.25, armL: { ...rig.armL, a: rig.armL.a - 0.02 * d }, armR: { ...rig.armR, a: rig.armR.a + 0.02 * d } }
  }
  let tilt = 0
  const k = i / Math.max(1, n - 1)
  let expression = spec.expression ?? 'open'
  switch (spec.name) {
    case 'happy':
      rig = { ...rig, lift: Math.abs(Math.sin(phi)) * 0.07 }
      break
    case 'worried':
      rig = { ...rig, lean: 0.03, armL: { a: -0.22, b: 2.2 }, armR: { a: 0.22, b: -2.2 } }
      tilt = -0.05
      break
    case 'sad':
      rig = { ...rig, lean: 0.07, armL: { a: -0.05, b: 0.18 }, armR: { a: 0.05, b: -0.18 } }
      tilt = 0.1
      break
    case 'wake': {
      const e = k * k * (3 - 2 * k)
      rig = lerpRig(rigFor('sleep', 0), rigFor('stand', 0), e)
      expression = i < 2 ? 'sleep' : 'open'
      break
    }
    case 'laydown':
      rig = lerpRig(rigFor('stand', 0), rigFor('laydown', 0), k)
      break
    default:
  }
  return { rig, expression, tilt, sway: Math.sin(phi + 1) * 0.8, z: spec.name === 'sleep' ? i / n : undefined }
}

const ctxOf = (c: Canvas): Ctx2D => c.getContext('2d') as unknown as Ctx2D

function begin(w: number, h: number, mode: DrawMode): { canvas: Canvas; ctx: Ctx2D } {
  const canvas = createCanvas(w, h)
  const ctx = ctxOf(canvas)
  if (mode === 'mask') {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, w, h)
  }
  return { canvas, ctx }
}

/** A whole-body transform: p' = to + R(rot) * diag(sx, sy) * (p - from). */
interface Xf {
  from: [number, number]
  to: [number, number]
  rot: number
  sx: number
  sy: number
}
const FIG_H = 4.4 // figure height in head units (u), roughly

/** Phase 34: tumble, lie down, landing squash. Same transform for art and mask so the tint lines up. */
function xformFor(spec: ClipSpec, i: number, n: number, w: number, h: number): Xf | null {
  if (!spec.xform) return null
  const u = w * UNIT_FRAC
  const ax = w * AXIS_FRAC
  const ground = h * GROUND
  const phi = (i / n) * TAU
  switch (spec.xform) {
    case 'spin': {
      const s = 0.62
      return { from: [ax, ground - 0.5 * FIG_H * u], to: [ax, h * 0.58], rot: phi, sx: s, sy: s }
    }
    case 'squash': {
      const sy = [0.74, 0.84, 1.07, 0.98, 1][i] ?? 1
      const sx = [1.18, 1.1, 0.95, 1.01, 1][i] ?? 1
      return { from: [ax, ground], to: [ax, ground], rot: 0, sx, sy }
    }
    case 'lay': {
      const k0 = spec.name === 'laydown' ? i / Math.max(1, n - 1) : 1
      const k = k0 * k0 * (3 - 2 * k0)
      const breathe = spec.name === 'laydown_sleep' ? 1 + 0.015 * Math.sin(phi) : 1
      const s = (1 - 0.4 * k) * breathe
      const c: [number, number] = [ax, ground - 0.5 * FIG_H * u]
      return { from: c, to: [ax - 0.4 * u * k, c[1] + (ground - 0.6 * u - c[1]) * k], rot: k * (Math.PI / 2), sx: s, sy: s }
    }
  }
}

function applyXform(src: Canvas, w: number, h: number, x: Xf, mode: DrawMode): Canvas {
  const { canvas } = begin(w, h, mode)
  const c = canvas.getContext('2d')
  c.translate(x.to[0], x.to[1])
  c.rotate(x.rot)
  c.scale(x.sx, x.sy)
  c.translate(-x.from[0], -x.from[1])
  c.drawImage(src, 0, 0)
  return canvas
}

function xformPoint(x: Xf, px: number, py: number): [number, number] {
  const dx = (px - x.from[0]) * x.sx
  const dy = (py - x.from[1]) * x.sy
  return [x.to[0] + dx * Math.cos(x.rot) - dy * Math.sin(x.rot), x.to[1] + dx * Math.sin(x.rot) + dy * Math.cos(x.rot)]
}

/** Glitch: horizontal bands shifted sideways. The same offsets are used for art and mask. */
function glitch(src: Canvas, w: number, h: number, frame: number, mode: DrawMode): Canvas {
  const strength = [0.5, 1, 0.8, 0.35][frame] ?? 0.5
  const rnd = mulberry32(frame * 7919 + 1)
  const { canvas, ctx } = begin(w, h, mode)
  const c = canvas.getContext('2d')
  c.drawImage(src, 0, 0)
  for (let b = 0; b < 5; b++) {
    const y = Math.floor(rnd() * h * 0.9)
    const bh = Math.floor((10 + rnd() * 34) * (h / 384))
    const dx = Math.round((rnd() - 0.5) * 2 * 18 * strength * (w / 248))
    c.clearRect(0, y, w, bh)
    if (mode === 'mask') {
      c.fillStyle = '#000'
      c.fillRect(0, y, w, bh)
    }
    c.drawImage(src, 0, y, w, bh, dx, y, w, bh)
  }
  void ctx
  return canvas
}

/** Beam in / out: a scanline reveal from the top plus a glow column. */
function beam(src: Canvas, w: number, h: number, k: number, arrive: boolean, mode: DrawMode, bold: number): Canvas {
  const { canvas } = begin(w, h, mode)
  const c = canvas.getContext('2d')
  const reveal = arrive ? k : 1 - k
  const glow = mode === 'art' ? 'rgb(140,255,255)' : '#00f'
  const ax = w * AXIS_FRAC
  const colW = w * UNIT_FRAC * 0.9
  c.globalAlpha = 0.5 * (arrive ? 1 - 0.6 * k : 0.4 + 0.6 * k)
  c.fillStyle = glow
  c.fillRect(ax - colW / 2, 0, colW, h * GROUND)
  c.globalAlpha = 1
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h * reveal)
  c.clip()
  c.drawImage(src, 0, 0)
  c.restore()
  c.fillStyle = glow
  c.fillRect(ax - colW * 0.9, Math.max(0, h * reveal - 2 * bold), colW * 1.8, 2 * bold + 1)
  return canvas
}

interface Rendered {
  /** One canvas per frame, art and (Smooth only) mask. */
  art: Canvas[]
  mask: Canvas[]
  faces: FaceAnchor[]
}

function renderBody(spec: ClipSpec, style: ArtStyle): Rendered {
  const { w, h } = CELL[style]
  const bold = style === 'pixel' ? 1.7 : 1
  const modes: DrawMode[] = style === 'smooth' ? ['art', 'mask'] : ['art']
  const out: Rendered = { art: [], mask: [], faces: [] }
  for (let i = 0; i < spec.frames; i++) {
    const pose = bodyPose(spec, i, spec.frames)
    for (const mode of modes) {
      const { canvas, ctx } = begin(w, h, mode)
      const r = drawShard(ctx, w, h, pose, mode, bold)
      const xf = xformFor(spec, i, spec.frames, w, h)
      let frame = xf ? applyXform(canvas, w, h, xf, mode) : canvas
      if (xf) {
        const [fx, fy] = xformPoint(xf, r.face.x, r.face.y)
        r.face = { x: fx, y: fy, rot: r.face.rot + xf.rot }
      }
      if (spec.effect === 'glitch') frame = glitch(frame, w, h, i, mode)
      if (spec.effect === 'arrive' || spec.effect === 'leave') frame = beam(frame, w, h, i / (spec.frames - 1), spec.effect === 'arrive', mode, bold)
      if (mode === 'art') {
        out.art.push(frame)
        // faces are stored in Smooth px whichever style renders (pixel faces scale by STYLE_DIV)
        const m = STYLE_DIV[style]
        out.faces.push({ x: round3(r.face.x * m), y: round3(r.face.y * m), rot: round3(r.face.rot) })
      } else out.mask.push(frame)
    }
  }
  return out
}

function renderOverlay(spec: ClipSpec, style: ArtStyle): Rendered {
  const div = STYLE_DIV[style]
  const kind = spec.kind === 'eyes' ? 'eyes' : 'mouth'
  const w = Math.round(OVERLAY_CELL[kind].w / div)
  const h = Math.round(OVERLAY_CELL[kind].h / div)
  const body = CELL[style]
  const u = body.w * UNIT_FRAC
  const bold = style === 'pixel' ? 1.7 : 1
  const modes: DrawMode[] = style === 'smooth' ? ['art', 'mask'] : ['art']
  const out: Rendered = { art: [], mask: [], faces: [] }
  const blinkOpen = [0.55, 0, 0, 0.5]
  for (let i = 0; i < spec.frames; i++) {
    for (const mode of modes) {
      const { canvas, ctx } = begin(w, h, mode)
      ctx.translate(w / 2 - OVERLAY_AT[kind].x / div, h / 2 - OVERLAY_AT[kind].y / div)
      if (kind === 'eyes') drawEyeOverlay(ctx, mode, u, bold, blinkOpen[i] ?? 0, spec.name === 'blink_glitch' ? (i % 2 ? 1 : 0.6) : 0)
      else drawMouthOverlay(ctx, mode, u, bold, MOUTH_OPEN[i] ?? 0)
      if (mode === 'art') out.art.push(canvas)
      else out.mask.push(canvas)
    }
  }
  return out
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000

function strip(frames: Canvas[], w: number, h: number, quantize: boolean, opaqueBg: boolean, outline = true): Buffer {
  const cv = createCanvas(w * frames.length, h)
  const c = cv.getContext('2d')
  if (opaqueBg) {
    c.fillStyle = '#000'
    c.fillRect(0, 0, cv.width, h)
  }
  frames.forEach((f, i) => c.drawImage(f, i * w, 0))
  if (quantize) {
    for (let i = 0; i < frames.length; i++) {
      const img = c.getImageData(i * w, 0, w, h)
      const q = quantizeFrame(img.data as unknown as Uint8ClampedArray, w, h, 128, PIXEL_PALETTE, outline)
      c.clearRect(i * w, 0, w, h)
      c.putImageData(new ImageData(q, w, h), i * w, 0)
    }
  }
  return cv.toBuffer('image/png')
}

function main(): void {
  const clips: ClipDef[] = []
  for (const style of ['smooth', 'pixel'] as const) {
    mkdirSync(join(outDir, style), { recursive: true })
    for (const spec of CLIP_SPECS) {
      const isBody = spec.kind === 'body'
      const r = isBody ? renderBody(spec, style) : renderOverlay(spec, style)
      const cw = isBody ? CELL[style].w : Math.round(OVERLAY_CELL[spec.kind as 'eyes' | 'mouth'].w / STYLE_DIV[style])
      const ch = isBody ? CELL[style].h : Math.round(OVERLAY_CELL[spec.kind as 'eyes' | 'mouth'].h / STYLE_DIV[style])
      writeFileSync(join(outDir, style, `${spec.name}.png`), strip(r.art, cw, ch, style === 'pixel', false, isBody))
      if (style === 'smooth') {
        writeFileSync(join(outDir, style, `${spec.name}.mask.png`), strip(r.mask, cw, ch, false, true))
        clips.push({
          ...spec,
          anchor: isBody ? { x: round3(CELL.smooth.w * AXIS_FRAC), y: round3(CELL.smooth.h * GROUND) } : { x: round3(OVERLAY_CELL[spec.kind as 'eyes' | 'mouth'].w / 2), y: round3(OVERLAY_CELL[spec.kind as 'eyes' | 'mouth'].h / 2) },
          ...(isBody ? { faces: r.faces } : {})
        })
      }
    }
  }
  const manifest: SpriteManifest = { version: 1, clips, palette: [...PIXEL_PALETTE] }
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n')
  console.log(`baked ${CLIP_SPECS.length} clips x 2 styles into ${outDir}`)
}

main()
