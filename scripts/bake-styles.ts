/**
 * Phase 37c: bakes Smooth and Pixel for Shard, Volt and Nyx FROM the packed Illustrated strips. `npm run bake:styles`.
 *
 *   illustrated(-volt|-nyx)/<clip>.png  ->  smooth-<char>/<clip>.png (+ .mask.png)   same 248x384 cell, edge clean-up
 *                                           pixel-<char>/<clip>.png                  124x192 cell, per-character palette
 *   resources/mascot/baked.json             clips, frame counts, cells and the Pixel palette of each character
 *
 * Smooth: magenta despill on the silhouette edge, soft alpha rim, loose specks and neighbour-cell slivers dropped, tint
 * mask recomputed from the cleaned pixels. Pixel: 2x alpha-weighted downscale, 28-colour median-cut palette per
 * character (ink + 27) shared by all its clips, nearest colour (no dither), ink outline only where the art has none.
 * Deterministic (no clock, no randomness). (The old code-drawn bake was removed in 37e.)
 * `--sheet=<dir>` also writes one contact sheet per character (3 themes) into that folder. Relative imports only.
 */
import { createCanvas, loadImage, ImageData } from '@napi-rs/canvas'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { boxDownscale, buildPalette, cleanAlpha, despillEdge, removeThinLines, quantizeToPalette } from '../src/shared/mascot/bakeart'
import { tintMask } from '../src/shared/mascot/aiart'
import { recolorPixel, recolorSmooth, themeKeys, type ThemeKeys } from '../src/shared/mascot/recolor'
import { CELL, PERCH_SEAT_FRAC, SHARD_AXIS_FRAC, type PaletteEntry } from '../src/shared/mascot/sprites'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dir = join(root, 'resources', 'mascot')
const CW = CELL.smooth.w
const CH = CELL.smooth.h
const PIXEL_DIV = 2
const PW = CW / PIXEL_DIV
const PH = CH / PIXEL_DIV
const PALETTE_SIZE = 28
const NYX_REACH = 74

interface Char {
  id: 'shard' | 'volt' | 'nyx'
  src: string
  /** Illustrated hair/edge spill is magenta on the AI sheets of Volt and Nyx; Shard's real magenta stays. */
  despill: boolean
}
const CHARS: Char[] = [
  { id: 'shard', src: 'illustrated', despill: false },
  { id: 'volt', src: 'illustrated-volt', despill: true },
  { id: 'nyx', src: 'illustrated-nyx', despill: true }
]

interface CharOut {
  clips: Record<string, number>
  smooth: { w: number; h: number }
  pixel: { w: number; h: number; div: number }
  palette: PaletteEntry[]
}

const clipsOf = (src: string): string[] =>
  readdirSync(join(dir, src))
    .filter((f) => /^[a-z_]+\.png$/.test(f))
    .map((f) => f.replace('.png', ''))
    .sort()

async function frames(src: string, clip: string): Promise<Uint8ClampedArray[]> {
  const img = await loadImage(join(dir, src, `${clip}.png`))
  const cv = createCanvas(img.width, img.height)
  const c = cv.getContext('2d')
  c.drawImage(img, 0, 0)
  const n = Math.round(img.width / CW)
  return Array.from({ length: n }, (_, i) => new Uint8ClampedArray(c.getImageData(i * CW, 0, CW, CH).data))
}

/** The Illustrated body strips of Shard have blank eyes (the irises live in their own gaze layer, drawn live only in that style): put them back at look 0 so Smooth and Pixel have eyes. */
async function paintIrises(src: string, clip: string, fr: Uint8ClampedArray[]): Promise<void> {
  const irisFile = join(dir, src, `${clip}.iris.png`)
  const clipFile = join(dir, src, `${clip}.eyeclip.png`)
  if (!existsSync(irisFile) || !existsSync(clipFile)) return
  const read = async (file: string): Promise<Uint8ClampedArray> => {
    const img = await loadImage(file)
    const cv = createCanvas(img.width, img.height)
    const c = cv.getContext('2d')
    c.drawImage(img, 0, 0)
    return new Uint8ClampedArray(c.getImageData(0, 0, img.width, img.height).data)
  }
  const iris = await read(irisFile)
  const eye = await read(clipFile)
  const W = CW * fr.length
  fr.forEach((d, f) => {
    for (let y = 0; y < CH; y++)
      for (let x = 0; x < CW; x++) {
        const si = (y * W + f * CW + x) * 4
        const di = (y * CW + x) * 4
        const a = (iris[si + 3] / 255) * (eye[si + 3] > 0 ? 1 : 0)
        if (a <= 0) continue
        for (let c = 0; c < 3; c++) d[di + c] = Math.round(iris[si + c] * a + d[di + c] * (1 - a))
        d[di + 3] = Math.max(d[di + 3], iris[si + 3])
      }
  })
}

function stripOf(fr: Uint8ClampedArray[], w: number, h: number, opaque = false): Buffer {
  const cv = createCanvas(w * fr.length, h)
  const c = cv.getContext('2d')
  if (opaque) {
    c.fillStyle = '#000'
    c.fillRect(0, 0, cv.width, h)
  }
  fr.forEach((d, i) => c.putImageData(new ImageData(d, w, h), i * w, 0))
  return cv.toBuffer('image/png')
}

/** Perch: what is left of the gray ledge bar (speckle along the seat line) is cleared; the figure's lavender skin and dark clothes are not neutral gray. */
function clearLedgeSpeckle(d: Uint8ClampedArray): void {
  const seat = Math.round(CH * PERCH_SEAT_FRAC)
  for (let y = Math.max(0, seat - 16); y < Math.min(CH, seat + 12); y++)
    for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4
      const mx = Math.max(d[i], d[i + 1], d[i + 2])
      const mn = Math.min(d[i], d[i + 1], d[i + 2])
      if (d[i + 3] > 0 && mx - mn < 34 && mx > 70 && mx < 205) d[i + 3] = 0
    }
}

/** Nyx: her tails are wider than the cell, so a figure cut at the cell border shows a spike of the neighbour's hair or a flat cut. Hair farther from the body axis than her own tail tips (`reach` px) is feathered away. */
function trimReach(d: Uint8ClampedArray, reach: number): void {
  const axis = CW * SHARD_AXIS_FRAC
  for (let x = 0; x < CW; x++) {
    const over = Math.abs(x - axis) - reach
    if (over <= 0) continue
    const k = Math.max(0, 1 - over / 5)
    for (let y = 0; y < CH; y++) d[(y * CW + x) * 4 + 3] = Math.round(d[(y * CW + x) * 4 + 3] * k)
  }
}

async function bakeChar(ch: Char): Promise<CharOut> {
  const sm = join(dir, `smooth-${ch.id}`)
  const px = join(dir, `pixel-${ch.id}`)
  mkdirSync(sm, { recursive: true })
  mkdirSync(px, { recursive: true })
  const smooth = new Map<string, Uint8ClampedArray[]>()
  for (const clip of clipsOf(ch.src)) {
    const fr = await frames(ch.src, clip)
    await paintIrises(ch.src, clip, fr)
    for (const d of fr) {
      if (ch.despill) despillEdge(d, CW, CH)
      if (ch.id === 'nyx') trimReach(d, NYX_REACH)
      if (clip.startsWith('perch')) {
        removeThinLines(d, CW, CH)
        clearLedgeSpeckle(d)
      }
      cleanAlpha(d, CW, CH, 24, ch.id === 'nyx' ? 0.6 : 0.12) // Nyx: a piece cut at the cell edge that is not joined to the figure is her neighbour's hair
    }
    smooth.set(clip, fr)
  }
  const small = new Map<string, Uint8ClampedArray[]>()
  for (const [clip, fr] of smooth) small.set(clip, fr.map((d) => boxDownscale(d, CW, CH, PIXEL_DIV)))
  const palette = buildPalette([...small.values()].flat(), PALETTE_SIZE)
  const out: CharOut = { clips: {}, smooth: { w: CW, h: CH }, pixel: { w: PW, h: PH, div: PIXEL_DIV }, palette }
  for (const [clip, fr] of smooth) {
    out.clips[clip] = fr.length
    writeFileSync(join(sm, `${clip}.png`), stripOf(fr, CW, CH))
    writeFileSync(join(sm, `${clip}.mask.png`), stripOf(fr.map((d) => tintMask(d)), CW, CH, true))
    writeFileSync(join(px, `${clip}.png`), stripOf((small.get(clip) as Uint8ClampedArray[]).map((d) => quantizeToPalette(d, PW, PH, palette)), PW, PH))
  }
  return out
}

const THEMES: ThemeKeys[] = [
  themeKeys('#a56bff', '#4dffc3', 'rgba(165,107,255,0.55)'),
  themeKeys('#ffb238', '#7fd6ff', 'rgba(255,178,56,0.5)'),
  themeKeys('#ff2e4d', '#f4f6ff', 'rgba(255,46,77,0.5)')
]
const SHEET_CLIPS = ['idle', 'perch', 'sleep', 'walk', 'wave', 'dance', 'think', 'happy']

/** Rows: illustrated, then smooth and pixel in 3 themes each. Cells at half Smooth size; pixel drawn x2 nearest. */
async function sheet(ch: Char, o: CharOut, outDir: string): Promise<void> {
  const clips = SHEET_CLIPS.filter((c) => o.clips[c])
  const z = 0.5
  const cw = CW * z
  const chh = CH * z
  const rows = 1 + 2 * THEMES.length
  const cv = createCanvas(cw * clips.length, chh * rows)
  const c = cv.getContext('2d')
  c.fillStyle = '#1a1626'
  c.fillRect(0, 0, cv.width, cv.height)
  const pickFrame = async (file: string, w: number, h: number): Promise<Uint8ClampedArray> => {
    const img = await loadImage(file)
    const t = createCanvas(img.width, img.height)
    const tc = t.getContext('2d')
    tc.drawImage(img, 0, 0)
    return new Uint8ClampedArray(tc.getImageData(0, 0, w, h).data)
  }
  for (let ci = 0; ci < clips.length; ci++) {
    const clip = clips[ci]
    const put = (d: Uint8ClampedArray, w: number, h: number, row: number, smoothing: boolean): void => {
      const t = createCanvas(w, h)
      t.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0)
      c.imageSmoothingEnabled = smoothing
      c.drawImage(t, ci * cw, row * chh, cw, chh)
    }
    put(await pickFrame(join(dir, ch.src, `${clip}.png`), CW, CH), CW, CH, 0, true)
    for (let ti = 0; ti < THEMES.length; ti++) {
      const s = await pickFrame(join(dir, `smooth-${ch.id}`, `${clip}.png`), CW, CH)
      recolorSmooth(s, await pickFrame(join(dir, `smooth-${ch.id}`, `${clip}.mask.png`), CW, CH), THEMES[ti])
      put(s, CW, CH, 1 + ti, true)
      const p = await pickFrame(join(dir, `pixel-${ch.id}`, `${clip}.png`), PW, PH)
      recolorPixel(p, o.palette, THEMES[ti])
      put(p, PW, PH, 1 + THEMES.length + ti, false)
    }
  }
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, `bake-sheet-${ch.id}.png`), cv.toBuffer('image/png'))
}

async function main(): Promise<void> {
  const sheetArg = process.argv.find((a) => a.startsWith('--sheet='))?.slice(8)
  const manifest: { version: 1; chars: Record<string, CharOut> } = { version: 1, chars: {} }
  for (const ch of CHARS) {
    if (!existsSync(join(dir, ch.src))) continue
    manifest.chars[ch.id] = await bakeChar(ch)
    if (sheetArg) await sheet(ch, manifest.chars[ch.id], sheetArg)
    console.log(`${ch.id}: ${Object.keys(manifest.chars[ch.id].clips).length} clips, palette ${manifest.chars[ch.id].palette.length}`)
  }
  writeFileSync(join(dir, 'baked.json'), JSON.stringify(manifest) + '\n')
}

void main()
