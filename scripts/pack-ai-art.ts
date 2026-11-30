/**
 * Phase 35: packs AI-generated sprite sheets (`art-src/ai/*.jpg`, gitignored) into the "Illustrated" art style.
 * `npm run pack:ai`.
 *
 * Per sheet: cut the flat magenta background (chroma key, border-connected only), split into equal cells, take the
 * largest blob of each cell as the figure, scale every frame by ONE factor (so the figure never pulses) and align it
 * by its axis (x) and by the feet or the ledge top (y). Writes `resources/mascot/illustrated/<clip>.png` (+ `.mask.png`
 * tint mask) as strips of `CELL.smooth` cells with exactly the clip's frame count, so the player runs them unchanged.
 * Also folds in the figure cut of the old `scripts/cut-ai-mascots.py` (same key logic, now in `src/shared/mascot/aiart.ts`).
 * Relative imports only (runs under tsx).
 */
import { createCanvas, loadImage, ImageData } from '@napi-rs/canvas'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { blobBox, cutBackground, keyFromCorners, growBlob, largestBlob, removeLedge, resampleFrames, sharedBase, tintMask, torsoCx } from '../src/shared/mascot/aiart'
import { extractEyes, type FrameEyes } from '../src/shared/mascot/aigaze'
import { GROUND } from '../src/shared/mascot/rig'
import { CELL, PERCH_SEAT_FRAC, SHARD_AXIS_FRAC, specOf, type ClipName } from '../src/shared/mascot/sprites'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = join(root, 'art-src', 'ai')
const charArg = process.argv.find((a) => a.startsWith('--char='))?.slice(7) ?? 'shard'
/** Phase 37: `--char=volt|nyx` packs `art-src/ai/<char>-<clip>.jpg` into `resources/mascot/illustrated-<char>/`; default is Shard. */
const outDir = join(root, 'resources', 'mascot', charArg === 'shard' ? 'illustrated' : `illustrated-${charArg}`)

interface Sheet {
  clip: ClipName
  file: string
  /** cells in the source sheet */
  cells: number
  /** source cells to use, in loop order (drop smeared / glitched frames); default all */
  use?: number[]
  /**
   * feet = bottom of every frame on the ground line; ledge = the gray bar's top on the seat line (perch);
   * shared = one ground line for the whole clip so hops stay hops; top = head top where the Smooth clip's head top is (dangle)
   */
  ground: 'feet' | 'ledge' | 'shared' | 'top'
  /** x alignment: bbox centre (default, symmetric clips) or the torso axis (raised / swung arms) */
  align?: 'torso'
  /** extra scale on top of the sheet-height rule, for sheets whose figure fills less of the cell (hops) */
  mul?: number
  /** shared ground only: how much of the hop height to keep (cells are only so tall) */
  hop?: number
  /** output frames whose eyes are closed (laughing): no iris is looked for, so hair tips are not taken for eyes */
  noEyes?: number[]
}

/** What has been generated so far. Add a row per accepted sheet. */
const SHEETS: Sheet[] = [
  { clip: 'idle', file: 'ai-idle.jpg', cells: 6, use: [0, 3, 5, 3], ground: 'feet' },
  { clip: 'perch', file: 'ai-perch.jpg', cells: 6, ground: 'ledge', mul: 0.82 },
  { clip: 'sleep', file: 'ai-sleep.jpg', cells: 6, ground: 'feet' },
  { clip: 'walk', file: 'ai-walk.jpg', cells: 8, use: [1, 2, 3, 4, 6, 7, 0], ground: 'feet', align: 'torso' },
  { clip: 'dance', file: 'ai-dance.jpg', cells: 6, ground: 'feet', align: 'torso' },
  { clip: 'wave', file: 'ai-wave.jpg', cells: 6, use: [0, 1, 2, 3, 2, 1], ground: 'feet', align: 'torso' },
  { clip: 'think', file: 'ai-think.jpg', cells: 6, ground: 'feet', align: 'torso' },
  { clip: 'surprised', file: 'ai-surprised.jpg', cells: 6, use: [1, 2, 3, 4, 3, 2], ground: 'shared', align: 'torso', hop: 0.5 },
  { clip: 'worried', file: 'ai-worried.jpg', cells: 6, ground: 'feet', align: 'torso' },
  { clip: 'happy', file: 'ai-happy.jpg', cells: 6, use: [5, 1, 2, 3, 1, 5], ground: 'shared', align: 'torso', mul: 1.1, hop: 0.45, noEyes: [2, 3] }
]

/** Frame picks per character (add `use` / `mul` / `hop` here as sheets come in); Shard keeps the rows above. */
const OTHER: Record<string, Sheet[]> = {
  volt: [
    { clip: 'idle', file: 'ai-idle.jpg', cells: 6, use: [0, 1, 2, 1], ground: 'feet' },
    { clip: 'perch', file: 'ai-perch.jpg', cells: 6, use: [0, 1, 2, 3, 4, 5], ground: 'ledge', mul: 0.82 },
    { clip: 'sleep', file: 'ai-sleep.jpg', cells: 6, use: [0, 1, 2, 1], ground: 'feet' },
    { clip: 'walk', file: 'ai-walk.jpg', cells: 8, use: [0, 1, 2, 3, 4, 5, 6, 7], ground: 'feet', align: 'torso' },
    { clip: 'happy', file: 'ai-happy.jpg', cells: 6, ground: 'shared', align: 'torso', mul: 1.1, hop: 0.45 },
    { clip: 'wave', file: 'ai-wave.jpg', cells: 6, use: [2, 3, 2, 3], ground: 'feet', align: 'torso' },
    { clip: 'dance', file: 'ai-dance.jpg', cells: 6, use: [0, 1, 2, 3, 4, 3], ground: 'feet', align: 'torso' },
    { clip: 'think', file: 'ai-think.jpg', cells: 6, use: [0, 1, 2, 1], ground: 'feet', align: 'torso' },
    { clip: 'surprised', file: 'ai-surprised.jpg', cells: 6, use: [1, 2, 3, 2], ground: 'shared', align: 'torso', hop: 0.5 }
  ],
  nyx: [
    { clip: 'idle', file: 'ai-idle.jpg', cells: 6, use: [0, 1, 5, 1], ground: 'feet' },
    { clip: 'perch', file: 'ai-perch.jpg', cells: 6, use: [0, 1, 2, 3, 4, 5], ground: 'ledge', mul: 0.82 },
    { clip: 'sleep', file: 'ai-sleep.jpg', cells: 6, use: [0, 1, 2, 1], ground: 'feet', mul: 0.84 },
    { clip: 'walk', file: 'ai-walk.jpg', cells: 8, use: [0, 1, 2, 3, 4, 5, 6, 7], ground: 'feet', align: 'torso' },
    { clip: 'happy', file: 'ai-happy.jpg', cells: 6, use: [0, 2, 5, 2], ground: 'shared', align: 'torso', mul: 1.1, hop: 0.45 },
    // wave/think are 3-frame sheets (Gemini ignored gap requests with 6 figures); ping-pong 0,1,2,1
    { clip: 'wave', file: 'ai-wave.jpg', cells: 3, use: [0, 1, 2, 1], ground: 'feet', align: 'torso', mul: 0.84 },
    { clip: 'dance', file: 'ai-dance.jpg', cells: 6, use: [0, 1, 2, 3, 2, 1], ground: 'feet', align: 'torso', mul: 0.84 },
    { clip: 'think', file: 'ai-think.jpg', cells: 3, use: [0, 1, 2, 1], ground: 'feet', align: 'torso', mul: 0.84 },
    { clip: 'surprised', file: 'ai-surprised.jpg', cells: 6, use: [1, 2, 3, 2], ground: 'shared', align: 'torso', hop: 0.5 }
  ]
}
/** Nyx: twin tails wider than the cell (phase 37b). */
const WIDE = charArg === 'nyx'
const FIT = WIDE ? 0.74 : 1 // wide hair has to fit the fixed cell
const ACTIVE: Sheet[] = charArg === 'shard' ? SHEETS : (OTHER[charArg] ?? []).map((r) => ({ ...r, file: `${charArg}-${r.file}`, mul: (r.mul ?? 1) * FIT }))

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

/**
 * Some Gemini sheets come as framed panels (thin black outline, white gutters, white margin). Columns / rows that are
 * mostly white or black are frame: repaint them (plus 4 px each side) with the key colour (phase 37).
 */
function eraseFrameLines(d: Uint8ClampedArray, w: number, h: number): void {
  const frame = (i: number): boolean => (d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215) || d[i] + d[i + 1] + d[i + 2] < 120
  const col = new Float32Array(w)
  const row = new Float32Array(h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (frame((y * w + x) * 4)) {
        col[x]++
        row[y]++
      }
  const badX = new Uint8Array(w)
  const badY = new Uint8Array(h)
  const grow = (n: number, v: Float32Array, len: number, out: Uint8Array): void => {
    for (let i = 0; i < n; i++) if (v[i] > len * 0.75) for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++) out[j] = 1
  }
  grow(w, col, h, badX)
  grow(h, row, w, badY)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (badX[x] || badY[y]) {
        const i = (y * w + x) * 4
        d[i] = 255
        d[i + 1] = 0
        d[i + 2] = 255
      }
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
  const rawRgba = new Uint8ClampedArray(rgba)
  eraseFrameLines(rgba, w, h)
  const alpha = cutBackground(rgba, w, h, keyFromCorners(rgba, w, h))
  // keyed before the frame/ledge erase: the legs under the ledge stay connected to the body through the ledge's dark line
  const alpha0 = cutBackground(rawRgba, w, h, keyFromCorners(rawRgba, w, h))
  const ledge = s.ground === 'ledge' ? removeLedge(rgba, w, h, s.cells) : null
  if (ledge !== null) for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]
  const cw = Math.floor(w / s.cells)
  const blobs: Uint8Array[] = []
  const boxes: Cut['boxes'] = []
  const seeds = Array.from({ length: s.cells }, (_, k) => largestBlob(alpha, w, h, k * cw, (k + 1) * cw))
  const mid = seeds.map((sd) => blobBox(sd, w, h)?.cx ?? 0)
  for (let k = 0; k < s.cells; k++) {
    // the figure may reach over the cell border (raised arm, hair): grow the cell's blob to the whole connected figure
    const seed = seeds[k]
    let blob = growBlob(alpha, w, h, seed, Math.max(0, k * cw - Math.floor(cw * 0.6)), Math.min(w, (k + 1) * cw + Math.floor(cw * 0.6)))
    if (WIDE) {
      // very wide hair touches the neighbours: grow through the (ledge-bridged) key, split the touching hair at the midline between figures
      const lo = k > 0 ? Math.floor((mid[k - 1] + mid[k]) / 2) : 0
      const hi = k < s.cells - 1 ? Math.ceil((mid[k] + mid[k + 1]) / 2) : w
      const g = growBlob(ledge !== null ? alpha0 : alpha, w, h, seed, lo, hi, 128, true)
      blob = new Uint8Array(g.length)
      for (let i = 0; i < g.length; i++) if (g[i] && alpha[i] > 128 && i % w >= lo && i % w < hi) blob[i] = 1
    }
    const b = blobBox(blob, w, h)
    if (!b) throw new Error(`${s.file}: cell ${k} is empty after keying`)
    blobs.push(blob)
    boxes.push(b)
  }
  return { rgba, alpha, w, h, cw, ledge, boxes, blobs }
}

/** Top and bottom row of Shard's old baked Smooth idle figure (measured in phase 37e before that art was deleted): the height every packed figure matches. */
const REF_IDLE = { top: 18, bottom: 379 } as const

/** Scale (output px per source px): the figure of the clip `ai-idle` gets the height of the baked Smooth idle figure. */
async function figureScale(idle: Cut): Promise<number> {
  const { top, bottom } = REF_IDLE
  const heights = idle.boxes.map((b) => b.y1 - b.y0).sort((a, b) => a - b)
  return (bottom - top + 1) / heights[Math.floor(heights.length / 2)]
}

/** Per clip and frame: the eye box for the gaze layer (null = no open eyes). Written to gaze.json. */
const gazeFile = join(outDir, 'gaze.json')
const gaze: Record<string, FrameEyes[]> = existsSync(gazeFile) ? JSON.parse(readFileSync(gazeFile, 'utf8')) : {}

async function pack(s: Sheet, scale: number, refH: number): Promise<void> {
  const k = await cut(s)
  const { w: CW, h: CH } = CELL.smooth
  const pick = resampleFrames(s.use ?? Array.from({ length: s.cells }, (_, i) => i), specOf(s.clip).frames)
  const sc = scale * (refH / k.h) * (s.mul ?? 1) // sheets of other heights keep the same figure size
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
  const base = sharedBase(pick.map((si) => k.boxes[si].y1))
  const topY = s.ground === 'top' ? REF_IDLE.top : 0
  pick.forEach((si, i) => {
    const b = k.boxes[si]
    // keep only the figure's blob (drop neighbour spill and specks) before scaling
    const pad = Math.floor(k.cw * 0.6)
    const fw = k.cw + 2 * pad
    const ox = si * k.cw - pad
    const fig = createCanvas(fw, k.h)
    const fc = fig.getContext('2d')
    const part = new Uint8ClampedArray(fw * k.h * 4)
    for (let y = 0; y < k.h; y++)
      for (let x = 0; x < fw; x++) {
        if (ox + x < 0 || ox + x >= k.w) continue
        const sIdx = y * k.w + ox + x
        if (k.blobs[si][sIdx]) for (let c = 0; c < 4; c++) part[(y * fw + x) * 4 + c] = k.rgba[sIdx * 4 + c]
      }
    fc.putImageData(new ImageData(part, fw, k.h), 0, 0)
    const dy =
      s.ground === 'ledge' && k.ledge !== null ? seatY - k.ledge * sc : s.ground === 'shared' ? groundY - (base - (base - b.y1) * (s.hop ?? 1)) * sc : s.ground === 'top' ? topY - b.y0 * sc : groundY - b.y1 * sc
    const axis = s.align === 'torso' ? torsoCx(k.blobs[si], k.w, b) : b.cx
    const dx = i * CW + CW * SHARD_AXIS_FRAC - (axis - ox) * sc
    ac.imageSmoothingQuality = 'high'
    ac.save()
    ac.beginPath()
    ac.rect(i * CW, 0, CW, CH) // a wide frame cannot bleed into the next cell
    ac.clip()
    ac.drawImage(fig, 0, 0, fw, k.h, dx, dy, fw * sc, k.h * sc)
    ac.restore()
  })
  const out = ac.getImageData(0, 0, art.width, CH)
  // eyes-only gaze: lift the irises out of the body strip into their own layer (phase 36)
  const eyes = extractEyes(out.data, CW, CH, pick.length, 0.5, s.noEyes)
  ac.putImageData(out, 0, 0)
  const m = tintMask(out.data)
  mc.putImageData(new ImageData(m, art.width, CH), 0, 0)
  mkdirSync(outDir, { recursive: true })
  const layer = (data: Uint8ClampedArray, file: string): void => {
    const cv = createCanvas(art.width, CH)
    cv.getContext('2d').putImageData(new ImageData(data, art.width, CH), 0, 0)
    writeFileSync(join(outDir, file), cv.toBuffer('image/png'))
  }
  gaze[s.clip] = eyes.frames
  if (eyes.frames.some((f) => f)) {
    layer(eyes.iris, `${s.clip}.iris.png`)
    layer(tintMask(eyes.iris), `${s.clip}.iris.mask.png`)
    layer(eyes.clip, `${s.clip}.eyeclip.png`)
  }
  writeFileSync(join(outDir, `${s.clip}.png`), art.toBuffer('image/png'))
  writeFileSync(join(outDir, `${s.clip}.mask.png`), mask.toBuffer('image/png'))
  console.log(`${s.clip}: eyes found in ${eyes.frames.filter((f) => f).length}/${pick.length} frames`)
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
  const idleSheet = ACTIVE.find((s) => s.clip === 'idle')
  if (!idleSheet) throw new Error('an idle sheet is needed: it sets the figure scale')
  const idle = await cut(idleSheet)
  const scale = await figureScale(idle)
  for (const s of ACTIVE) {
    if (!existsSync(join(srcDir, s.file))) {
      console.warn(`skip ${s.clip}: ${s.file} not found`)
      continue
    }
    await pack(s, scale, idle.h)
  }
  writeFileSync(gazeFile, JSON.stringify(gaze)) // clips from earlier runs keep their entries
}

void main()
