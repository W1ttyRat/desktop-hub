/**
 * Phase 35: packs AI-generated sprite sheets (`art-src/ai/*.jpg`, gitignored) into the "Illustrated" art style.
 * `npm run pack:ai`.
 *
 * Per sheet: cut the flat magenta background (chroma key, border-connected only), split into equal cells, take the
 * largest blob of each cell as the figure, scale every frame by ONE factor (so the figure never pulses) and align it
 * by its axis (x) and by the feet or the ledge top (y). Writes `resources/mascot/illustrated/<clip>.png` (+ `.mask.png`
 * tint mask) as strips of `CELL.smooth` cells with exactly the clip's frame count, so the player runs them unchanged.
 * Also folds in the figure cut of the old `scripts/cut-ai-mascots.py` (same key logic, now in `src/shared/aiart.ts`).
 * Relative imports only (runs under tsx).
 */
import { createCanvas, loadImage, ImageData } from '@napi-rs/canvas'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { blobBox, cutBackground, keyFromCorners, largestBlob, removeLedge, resampleFrames, tintMask } from '../src/shared/aiart'
import { GROUND } from '../src/shared/rig'
import { CELL, PERCH_SEAT_FRAC, SHARD_AXIS_FRAC, specOf, type ClipName } from '../src/shared/sprites'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = join(root, 'art-src', 'ai')
const outDir = join(root, 'resources', 'mascot', 'illustrated')

interface Sheet {
  clip: ClipName
  file: string
  /** cells in the source sheet */
  cells: number
  /** source cells to use, in loop order (drop smeared / glitched frames); default all */
  use?: number[]
  /** feet = bottom of the figure on the ground line; ledge = the gray bar's top on the seat line (perch) */
  ground: 'feet' | 'ledge'
}

/** What has been generated so far. Add a row per accepted sheet. */
const SHEETS: Sheet[] = [
  { clip: 'idle', file: 'ai-idle.jpg', cells: 6, use: [0, 3, 5, 3], ground: 'feet' },
  { clip: 'perch', file: 'ai-perch.jpg', cells: 6, ground: 'ledge' },
  { clip: 'sleep', file: 'ai-sleep.jpg', cells: 6, ground: 'feet' }
]

interface Cut {
  rgba: Uint8ClampedArray
  alpha: Uint8Array
  w: number
  h: number
  cw: number
  ledge: number | null
  boxes: NonNullable<ReturnType<typeof blobBox>>[]
  blobs: Uint8Array[]
}

async function cut(s: Sheet): Promise<Cut> {
  const img = await loadImage(readFileSync(join(srcDir, s.file)))
  const w = img.width
  const h = img.height
  const cv = createCanvas(w, h)
  const c = cv.getContext('2d')
  c.drawImage(img, 0, 0)
  const data = c.getImageData(0, 0, w, h).data
  const rgba = new Uint8ClampedArray(data)
  const alpha = cutBackground(rgba, w, h, keyFromCorners(rgba, w, h))
  const ledge = s.ground === 'ledge' ? removeLedge(rgba, w, h) : null
  if (ledge !== null) for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]
  const cw = Math.floor(w / s.cells)
  const blobs: Uint8Array[] = []
  const boxes: Cut['boxes'] = []
  for (let k = 0; k < s.cells; k++) {
    const blob = largestBlob(alpha, w, h, k * cw, (k + 1) * cw)
    const b = blobBox(blob, w, h)
    if (!b) throw new Error(`${s.file}: cell ${k} is empty after keying`)
    blobs.push(blob)
    boxes.push(b)
  }
  return { rgba, alpha, w, h, cw, ledge, boxes, blobs }
}

/** Scale (output px per source px): the figure of the clip `ai-idle` gets the height of the baked Smooth idle figure. */
async function figureScale(idle: Cut): Promise<number> {
  const smooth = await loadImage(readFileSync(join(root, 'resources', 'mascot', 'smooth', 'idle.png')))
  const cv = createCanvas(CELL.smooth.w, CELL.smooth.h)
  const c = cv.getContext('2d')
  c.drawImage(smooth, 0, 0)
  const d = c.getImageData(0, 0, CELL.smooth.w, CELL.smooth.h).data
  let top = CELL.smooth.h
  let bottom = 0
  for (let y = 0; y < CELL.smooth.h; y++) for (let x = 0; x < CELL.smooth.w; x++) if (d[(y * CELL.smooth.w + x) * 4 + 3] > 40) (top = Math.min(top, y)), (bottom = Math.max(bottom, y))
  const heights = idle.boxes.map((b) => b.y1 - b.y0).sort((a, b) => a - b)
  return (bottom - top + 1) / heights[Math.floor(heights.length / 2)]
}

async function pack(s: Sheet, scale: number, refH: number): Promise<void> {
  const k = await cut(s)
  const { w: CW, h: CH } = CELL.smooth
  const pick = resampleFrames(s.use ?? Array.from({ length: s.cells }, (_, i) => i), specOf(s.clip).frames)
  const sc = scale * (refH / k.h) // sheets of other heights keep the same figure size
  const art = createCanvas(CW * pick.length, CH)
  const mask = createCanvas(CW * pick.length, CH)
  const ac = art.getContext('2d')
  const mc = mask.getContext('2d')
  mc.fillStyle = '#000'
  mc.fillRect(0, 0, mask.width, CH)
  const srcCv = createCanvas(k.w, k.h)
  srcCv.getContext('2d').putImageData(new ImageData(k.rgba, k.w, k.h), 0, 0)
  const seatY = CH * PERCH_SEAT_FRAC
  const groundY = CH * GROUND
  pick.forEach((si, i) => {
    const b = k.boxes[si]
    // keep only the figure's blob (drop neighbour spill and specks) before scaling
    const fig = createCanvas(k.cw, k.h)
    const fc = fig.getContext('2d')
    const part = new Uint8ClampedArray(k.cw * k.h * 4)
    for (let y = 0; y < k.h; y++)
      for (let x = 0; x < k.cw; x++) {
        const sIdx = y * k.w + si * k.cw + x
        if (k.blobs[si][sIdx]) for (let c = 0; c < 4; c++) part[(y * k.cw + x) * 4 + c] = k.rgba[sIdx * 4 + c]
      }
    fc.putImageData(new ImageData(part, k.cw, k.h), 0, 0)
    const dy = s.ground === 'ledge' && k.ledge !== null ? seatY - k.ledge * sc : groundY - b.y1 * sc
    const dx = i * CW + CW * SHARD_AXIS_FRAC - (b.cx - si * k.cw) * sc
    ac.imageSmoothingQuality = 'high'
    ac.save()
    ac.beginPath()
    ac.rect(i * CW, 0, CW, CH) // a wide frame cannot bleed into the next cell
    ac.clip()
    ac.drawImage(fig, 0, 0, k.cw, k.h, dx, dy, k.cw * sc, k.h * sc)
    ac.restore()
  })
  const out = ac.getImageData(0, 0, art.width, CH)
  const m = tintMask(out.data)
  mc.putImageData(new ImageData(m, art.width, CH), 0, 0)
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, `${s.clip}.png`), art.toBuffer('image/png'))
  writeFileSync(join(outDir, `${s.clip}.mask.png`), mask.toBuffer('image/png'))
  console.log(`${s.clip}: ${pick.length} frames from ${s.file} (scale ${sc.toFixed(3)}, ${s.ground})`)
}

/** Front-view figure cut of a character sheet (`<name>-sheet.jpg`, left half) into the mascot picture (was cut-ai-mascots.py). */
const FIGURES: Record<string, { hole?: number; despillGreen?: boolean }> = { volt: {}, nyx: { hole: 80, despillGreen: true } }
const FIG_HEIGHT = 720 // largest pet is 360 px, 2x for HiDPI

async function cutFigures(): Promise<void> {
  const figDir = join(root, 'src', 'renderer', 'src', 'mascot', 'art')
  mkdirSync(figDir, { recursive: true })
  for (const [name, tune] of Object.entries(FIGURES)) {
    const file = join(srcDir, `${name}-sheet.jpg`)
    if (!existsSync(file)) continue
    const img = await loadImage(readFileSync(file))
    const hw = Math.floor(img.width / 2)
    const cv = createCanvas(hw, img.height)
    const c = cv.getContext('2d')
    c.drawImage(img, 0, 0, hw, img.height, 0, 0, hw, img.height)
    const rgba = c.getImageData(0, 0, hw, img.height).data
    const key = keyFromCorners(rgba, hw, img.height)
    const alpha = cutBackground(rgba, hw, img.height, key, { hole: tune.hole })
    if (tune.despillGreen) for (let i = 0; i < alpha.length; i++) rgba[i * 4 + 1] = Math.min(rgba[i * 4 + 1], Math.max(rgba[i * 4], rgba[i * 4 + 2]))
    const b = blobBox(largestBlob(alpha, hw, img.height, 0, hw, 30), hw, img.height)
    if (!b) throw new Error(`${name}: nothing left after keying`)
    const cut = createCanvas(hw, img.height)
    cut.getContext('2d').putImageData(new ImageData(rgba, hw, img.height), 0, 0)
    const bh = b.y1 - b.y0
    const sc = FIG_HEIGHT / bh
    const out = createCanvas(Math.round((b.x1 - b.x0) * sc), FIG_HEIGHT)
    out.getContext('2d').drawImage(cut, b.x0, b.y0, b.x1 - b.x0, bh, 0, 0, out.width, out.height)
    writeFileSync(join(figDir, `${name}.png`), out.toBuffer('image/png'))
    console.log(`figure ${name}: ${out.width}x${out.height}`)
  }
}

async function main(): Promise<void> {
  if (process.argv.includes('--figures')) return cutFigures()
  const idleSheet = SHEETS.find((s) => s.clip === 'idle')
  if (!idleSheet) throw new Error('an idle sheet is needed: it sets the figure scale')
  const idle = await cut(idleSheet)
  const scale = await figureScale(idle)
  for (const s of SHEETS) {
    if (!existsSync(join(srcDir, s.file))) {
      console.warn(`skip ${s.clip}: ${s.file} not found`)
      continue
    }
    await pack(s, scale, idle.h)
  }
}

void main()
