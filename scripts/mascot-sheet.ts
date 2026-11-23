/**
 * Dev tool: renders a contact sheet of the baked mascot (every body clip x style x theme, with the blink and mouth
 * overlays composited at the manifest's face anchors). `npm run sheet:mascot -- <out.png> [clip,clip] [frame]`.
 */
import { createCanvas, loadImage, ImageData } from '@napi-rs/canvas'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { recolorPixel, recolorSmooth, themeKeys, type ThemeKeys } from '../src/shared/recolor'
import { CELL, OVERLAY_AT, STYLE_DIV, type ArtStyle, type SpriteManifest } from '../src/shared/sprites'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dir = join(root, 'resources', 'mascot')
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as SpriteManifest
const out = process.argv[2] ?? 'sheet.png'
const only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : null
const frameArg = process.argv[4] ? Number(process.argv[4]) : -1
const THEMES: ThemeKeys[] = [
  themeKeys('#a56bff', '#4dffc3', 'rgba(165,107,255,0.55)'),
  themeKeys('#ffb238', '#7fd6ff', 'rgba(255,178,56,0.5)'),
  themeKeys('#ff2e4d', '#f4f6ff', 'rgba(255,46,77,0.5)')
]
const ZOOM = 1

async function main(): Promise<void> {
  const bodies = manifest.clips.filter((c) => c.kind === 'body' && (!only || only.includes(c.name)))
  const rows: { style: ArtStyle; theme: ThemeKeys | null }[] = []
  for (const style of ['smooth', 'pixel'] as const) for (const theme of THEMES) rows.push({ style, theme })
  const cw = CELL.smooth.w * ZOOM
  const ch = CELL.smooth.h * ZOOM
  const sheet = createCanvas(cw * bodies.length, ch * rows.length)
  const sc = sheet.getContext('2d')
  sc.fillStyle = '#1a1626'
  sc.fillRect(0, 0, sheet.width, sheet.height)
  const cache = new Map<string, Awaited<ReturnType<typeof loadImage>>>()
  const load = async (p: string): Promise<Awaited<ReturnType<typeof loadImage>>> => {
    let i = cache.get(p)
    if (!i) cache.set(p, (i = await loadImage(p)))
    return i
  }
  async function recolored(style: ArtStyle, name: string, theme: ThemeKeys): Promise<ReturnType<typeof createCanvas>> {
    const img = await load(join(dir, style, `${name}.png`))
    const cv = createCanvas(img.width, img.height)
    const c = cv.getContext('2d')
    c.drawImage(img, 0, 0)
    const d = c.getImageData(0, 0, img.width, img.height)
    if (style === 'smooth') {
      const m = await load(join(dir, style, `${name}.mask.png`))
      const mc = createCanvas(m.width, m.height)
      const mx = mc.getContext('2d')
      mx.drawImage(m, 0, 0)
      recolorSmooth(d.data as unknown as Uint8ClampedArray, mx.getImageData(0, 0, m.width, m.height).data as unknown as Uint8ClampedArray, theme)
    } else recolorPixel(d.data as unknown as Uint8ClampedArray, manifest.palette, theme)
    c.putImageData(new ImageData(d.data as unknown as Uint8ClampedArray, d.width, d.height), 0, 0)
    return cv
  }
  for (let r = 0; r < rows.length; r++) {
    const { style, theme } = rows[r]
    const div = STYLE_DIV[style]
    const cell = CELL[style]
    sc.imageSmoothingEnabled = style === 'smooth'
    for (let ci = 0; ci < bodies.length; ci++) {
      const clip = bodies[ci]
      const f = frameArg >= 0 ? Math.min(frameArg, clip.frames - 1) : Math.floor(clip.frames / 3)
      const strip = await recolored(style, clip.name, theme!)
      const dx = ci * cw
      const dy = r * ch
      const k = (ZOOM * CELL.smooth.h) / cell.h
      sc.drawImage(strip, f * cell.w, 0, cell.w, cell.h, dx, dy, cell.w * k, cell.h * k)
      // overlays: blink (closed frame) on the left half of the row, mouth open on the right: only for clips that allow them
      const face = clip.faces![f]
      for (const [name, frame, kind] of [['blink', 1, 'eyes'], ['mouth', 3, 'mouth']] as const) {
        if (!(clip.overlays?.[kind])) continue
        if (kind === 'eyes' && ci % 2 === 0) continue
        if (kind === 'mouth' && ci % 2 === 1) continue
        const ov = manifest.clips.find((c) => c.name === name)!
        const os = await recolored(style, name, theme!)
        const ow = os.width / ov.frames
        const oh = os.height
        const ox = (face.x + OVERLAY_AT[kind].x) / div
        const oy = (face.y + OVERLAY_AT[kind].y) / div
        sc.save()
        sc.translate(dx + ox * k, dy + oy * k)
        if (style === 'smooth') sc.rotate(face.rot)
        sc.drawImage(os, frame * ow, 0, ow, oh, (-ow / 2) * k, (-oh / 2) * k, ow * k, oh * k)
        sc.restore()
      }
    }
  }
  writeFileSync(out, sheet.toBuffer('image/png'))
  console.log(`wrote ${out} (${sheet.width}x${sheet.height})`)
}
void main()
