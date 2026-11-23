import type { MascotInputs } from '@shared/mascot'
import type { HoloColors } from './HologramLayer'

/** Mouth openness for each viseme (0 = closed). */
const MOUTH_OPEN = [0, 0.25, 0.6, 0.9, 0.45, 0.7, 0.35, 0.8]

const INK = '#0c0a14'
const INK_LIT = '#221d33'
const FACE = '#ece8f7'
const FACE_SHADE = '#c6c0da'
const SHADE = 'rgba(0,0,0,0.34)'
const LIT = 'rgba(255,255,255,0.2)'

type Ctx = CanvasRenderingContext2D
type Pt = [number, number]

function path(ctx: Ctx, pts: Pt[]): void {
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.closePath()
}

function poly(ctx: Ctx, pts: Pt[], fill: string, edge?: number): void {
  path(ctx, pts)
  ctx.fillStyle = fill
  ctx.fill()
  if (edge) {
    ctx.strokeStyle = INK
    ctx.lineWidth = edge
    ctx.stroke()
  }
}

/** A two-tone shard: triangle a-b-tip split from the base midpoint to the tip; the b half is shaded. */
function shard(ctx: Ctx, a: Pt, b: Pt, tip: Pt, fill: string, edge: number): void {
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  poly(ctx, [a, b, tip], fill)
  poly(ctx, [m, b, tip], SHADE)
  poly(ctx, [a, m, tip], LIT)
  path(ctx, [a, b, tip])
  ctx.strokeStyle = INK
  ctx.lineWidth = edge
  ctx.stroke()
}

/** A four-point slab folded along a-c: the far half is shaded; `deep` darkens it as a back layer. */
function slab(ctx: Ctx, a: Pt, b: Pt, c: Pt, d: Pt, fill: string, edge: number, deep = false): void {
  poly(ctx, [a, b, c, d], fill)
  poly(ctx, [a, c, d], SHADE)
  if (deep) poly(ctx, [a, b, c, d], 'rgba(0,0,0,0.3)')
  path(ctx, [a, b, c, d])
  ctx.strokeStyle = INK
  ctx.lineWidth = edge
  ctx.stroke()
}

function eye(ctx: Ctx, x: number, y: number, u: number, side: -1 | 1, s: MascotInputs, c: HoloColors, look: { x: number; y: number }, blinkK: number): void {
  const sleeping = s.state === 'sleeping'
  const thinking = s.state === 'thinking'
  const happy = s.emotion === 'happy' && !sleeping
  const sadish = s.emotion === 'worried' || s.emotion === 'sad'
  const big = s.emotion === 'curious' && side === 1 ? 1.18 : 1
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(big, big)
  ctx.lineJoin = 'miter'

  if (sleeping) {
    poly(ctx, [[-side * u * 0.3, u * 0.02], [side * u * 0.42, -u * 0.02], [side * u * 0.38, u * 0.06], [-side * u * 0.28, u * 0.08]], INK)
    ctx.restore()
    return
  }
  if (happy) {
    // ^ chevron
    poly(ctx, [[-side * u * 0.32, u * 0.1], [side * u * 0.02, -u * 0.18], [side * u * 0.4, u * 0.08], [side * u * 0.3, u * 0.14], [side * u * 0.02, -u * 0.06], [-side * u * 0.24, u * 0.16]], INK)
    ctx.restore()
    return
  }

  const k = Math.max(0.08, blinkK)
  const inner: Pt = [-side * u * 0.3, u * (sadish ? -0.02 : 0.04)]
  const top: Pt = [side * u * 0.0, -u * 0.2 * k]
  const flick: Pt = [side * u * 0.46, -u * (0.24 + (sadish ? -0.06 : 0)) * Math.max(0.5, k)]
  const outer: Pt = [side * u * 0.3, u * 0.0]
  const bottom: Pt = [side * u * 0.02, u * 0.15 * k]
  const white: Pt[] = [inner, top, outer, bottom]

  poly(ctx, white, '#fbfaff')
  // diamond iris, clipped to the eye, follows the gaze (looks up while thinking)
  ctx.save()
  path(ctx, white)
  ctx.clip()
  const ix = look.x * u * 0.1 + side * u * 0.02
  const iy = look.y * u * 0.06 + (thinking ? -u * 0.1 : 0)
  const r = u * 0.17
  poly(ctx, [[ix, iy - r * 1.2], [ix + r, iy], [ix, iy + r * 1.2], [ix - r, iy]], c.primary)
  poly(ctx, [[ix, iy], [ix + r, iy], [ix, iy + r * 1.2]], SHADE)
  poly(ctx, [[ix, iy - r * 0.55], [ix + r * 0.4, iy], [ix, iy + r * 0.55], [ix - r * 0.4, iy]], INK)
  ctx.fillStyle = '#fff'
  ctx.fillRect(ix - r * 0.75, iy - r * 0.75, r * 0.38, r * 0.38)
  ctx.restore()
  // heavy upper liner with the cat-eye flick
  poly(ctx, [inner, top, flick, outer, [side * u * 0.26, -u * 0.05 * k], [0, -u * 0.12 * k], [-side * u * 0.3, -u * 0.02]], INK)
  ctx.restore()
}

function mouth(ctx: Ctx, cx: number, y: number, u: number, s: MascotInputs): void {
  const open = s.isTalking ? MOUTH_OPEN[s.visemeIndex] ?? 0 : 0
  if (open > 0.05) {
    const hw = u * (0.12 + open * 0.06)
    const hh = u * (0.04 + open * 0.14)
    poly(ctx, [[cx - hw, y - hh * 0.3], [cx - hw * 0.4, y - hh], [cx + hw * 0.5, y - hh * 0.8], [cx + hw, y - hh * 0.1], [cx + hw * 0.3, y + hh], [cx - hw * 0.5, y + hh * 0.8]], INK)
    poly(ctx, [[cx - hw * 0.45, y + hh * 0.75], [cx + hw * 0.3, y + hh * 0.95], [cx + hw * 0.05, y + hh * 0.2]], '#ff6f8f')
    return
  }
  if (s.emotion === 'happy' && s.state !== 'sleeping') {
    poly(ctx, [[cx - u * 0.2, y - u * 0.04], [cx + u * 0.2, y - u * 0.04], [cx + u * 0.02, y + u * 0.16]], INK)
    poly(ctx, [[cx - u * 0.06, y + u * 0.08], [cx + u * 0.08, y + u * 0.08], [cx + u * 0.02, y + u * 0.15]], '#ff6f8f')
    return
  }
  const down = s.emotion === 'sad' || s.emotion === 'worried' ? 1 : 0
  ctx.strokeStyle = INK
  ctx.lineWidth = u * 0.055
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  ctx.moveTo(cx - u * 0.15, y + (down ? u * 0.05 : 0))
  ctx.lineTo(cx + u * 0.02, y - (down ? u * 0.03 : -u * 0.03))
  ctx.lineTo(cx + u * 0.15, y + (down ? u * 0.06 : -u * 0.02))
  ctx.stroke()
}

/**
 * Original faceted netrunner girl: flat two-tone polygon shards, a swept blade crest, cat-eye liner,
 * cheek glyphs and an ear fin. Hair/iris/panel colours come from the active theme tokens. See docs/mascot-style.md.
 */
export function drawShardGirl(
  ctx: Ctx,
  w: number,
  h: number,
  s: MascotInputs,
  c: HoloColors,
  t: number,
  look: { x: number; y: number },
  blink: number,
  pokeAge: number
): void {
  const sleeping = s.state === 'sleeping'
  const thinking = s.state === 'thinking'
  const curious = s.emotion === 'curious'
  const u = w * 0.15
  const cx = w * 0.46 // crest sweeps right, so the figure sits a little left
  const edge = Math.max(1, u * 0.035)
  const bob = Math.sin(t * (sleeping ? 0.8 : 1.6)) * h * 0.008
  const wobble = pokeAge < 0.6 ? Math.sin((pokeAge / 0.6) * Math.PI * 4) * (1 - pokeAge / 0.6) * 0.08 : 0
  const tilt = look.x * 0.05 + wobble + (sleeping ? 0.12 : 0) + (s.emotion === 'worried' ? -0.04 : 0) + (curious ? 0.1 : 0)
  const sway = Math.sin(t * 1.3)
  const fy = h * 0.46 + bob + (sleeping ? h * 0.025 : 0)
  const sy = fy + u * 1.6
  const blinkK = blink > 0 ? Math.abs(1 - blink * 2) : 1
  const P = c.primary
  const S = c.secondary

  ctx.save()
  ctx.lineJoin = 'miter'

  // ---- bust ----
  poly(ctx, [[cx - u * 2.5, h], [cx - u * 2.15, sy + u * 0.55], [cx - u * 1.3, sy], [cx - u * 0.35, sy - u * 0.12], [cx + u * 0.35, sy - u * 0.12], [cx + u * 1.3, sy], [cx + u * 2.15, sy + u * 0.55], [cx + u * 2.5, h]], INK)
  poly(ctx, [[cx - u * 1.3, sy], [cx - u * 0.35, sy - u * 0.12], [cx - u * 0.6, h], [cx - u * 2.0, h]], INK_LIT)
  // diagonal chest panel
  poly(ctx, [[cx - u * 1.25, sy + u * 0.05], [cx - u * 0.75, sy - u * 0.02], [cx + u * 1.05, h], [cx + u * 0.35, h]], P, edge)
  poly(ctx, [[cx - u * 0.75, sy - u * 0.02], [cx + u * 1.05, h], [cx + u * 0.7, h], [cx - u * 0.95, sy + u * 0.02]], SHADE)
  poly(ctx, [[cx + u * 1.0, sy + u * 0.45], [cx + u * 1.6, sy + u * 0.6], [cx + u * 1.1, sy + u * 0.62]], S)
  poly(ctx, [[cx + u * 1.15, sy + u * 0.8], [cx + u * 1.75, sy + u * 0.95], [cx + u * 1.25, sy + u * 0.97]], S)
  // pauldrons (asymmetric)
  shard(ctx, [cx - u * 2.1, sy + u * 0.5], [cx - u * 1.15, sy + u * 0.02], [cx - u * 2.35, sy - u * 0.5], P, edge)
  shard(ctx, [cx + u * 1.2, sy + u * 0.05], [cx + u * 2.05, sy + u * 0.5], [cx + u * 2.15, sy - u * 0.15], P, edge)
  // neck + high collar
  poly(ctx, [[cx - u * 0.24, fy + u * 0.9], [cx + u * 0.24, fy + u * 0.9], [cx + u * 0.3, sy], [cx - u * 0.3, sy]], FACE_SHADE)
  both((side) => {
    poly(ctx, [[cx + side * u * 0.28, sy + u * 0.1], [cx + side * u * 0.85, sy + u * 0.05], [cx + side * u * 0.58, sy - u * 0.62]], INK, edge)
    poly(ctx, [[cx + side * u * 0.58, sy - u * 0.62], [cx + side * u * 0.66, sy - u * 0.4], [cx + side * u * 0.36, sy + u * 0.05], [cx + side * u * 0.3, sy + u * 0.05]], S)
  })

  // ---- head (tilts around the neck) ----
  ctx.save()
  ctx.translate(cx, fy + u * 1.2)
  ctx.rotate(tilt)
  ctx.translate(-cx, -(fy + u * 1.2))

  // back crest: blade shards swept up and back to the right; tips sway
  const tip = (x: number, y: number, k: number): Pt => [cx + u * (x + sway * 0.07 * k), fy + u * (y + Math.cos(t * 1.1 + k) * 0.04 * k)]
  ctx.shadowColor = c.glow
  ctx.shadowBlur = 12
  poly(ctx, [[cx - u * 0.9, fy - u * 0.4], [cx, fy - u * 1.15], [cx + u * 1.0, fy - u * 0.2], [cx + u * 0.8, fy + u * 0.4]], INK)
  ctx.shadowBlur = 0
  const at = (x: number, y: number): Pt => [cx + u * x, fy + u * y]
  // deep layer: wide dark slabs give the crest its mass
  slab(ctx, at(0.2, -0.9), at(1.0, 0.6), tip(2.3, 1.15, 2.5), tip(2.55, -0.35, 3), P, edge, true)
  slab(ctx, at(-0.5, -1.0), at(0.9, -0.4), tip(2.4, -1.3, 3), tip(1.7, -2.35, 3), P, edge, true)
  slab(ctx, at(-0.95, 0.0), at(-0.9, -0.7), tip(-1.55, -0.6, 2), tip(-1.4, 1.95, 2), P, edge, true)
  // front layer: two-tone blades
  shard(ctx, at(-0.95, -0.2), at(-0.7, 0.4), tip(-1.25, 2.1, 2), P, edge)
  shard(ctx, at(-0.95, -0.55), at(-0.3, -1.05), tip(-1.05, -2.2, 2.5), P, edge)
  shard(ctx, at(-0.4, -1.05), at(0.35, -1.0), tip(0.75, -2.55, 3), P, edge)
  shard(ctx, at(0.1, -1.0), at(0.75, -0.75), tip(2.05, -1.95, 3), P, edge)
  shard(ctx, at(0.5, -0.8), at(0.95, -0.2), tip(2.6, -0.85, 3), P, edge)
  shard(ctx, at(0.75, -0.35), at(0.95, 0.4), tip(2.35, 0.55, 2.5), P, edge)
  // detached fragments drifting off the crest
  const frag = (x: number, y: number, r: number, ph: number): void => {
    const fx = cx + u * (x + Math.sin(t * 0.9 + ph) * 0.08)
    const fyy = fy + u * (y + Math.cos(t * 1.2 + ph) * 0.08)
    shard(ctx, [fx - u * r, fyy], [fx, fyy + u * r * 0.7], [fx + u * r * 1.2, fyy - u * r], P, edge)
  }
  frag(2.75, -1.6, 0.18, 0)
  frag(-1.75, -1.4, 0.13, 2)
  frag(2.85, 0.15, 0.12, 4)

  // ear fin (glows while thinking)
  ctx.shadowColor = S
  ctx.shadowBlur = thinking ? 10 + Math.sin(t * 6) * 6 : 0
  poly(ctx, [[cx + u * 0.85, fy + u * 0.05], [cx + u * 0.9, fy + u * 0.5], [cx + u * 1.45, fy - u * 0.35]], S, edge)
  ctx.shadowBlur = 0

  // faceted face: lit left half, shaded right half
  const face: Pt[] = [[cx - u * 0.82, fy - u * 0.75], [cx + u * 0.82, fy - u * 0.75], [cx + u * 0.92, fy + u * 0.05], [cx + u * 0.5, fy + u * 0.85], [cx, fy + u * 1.15], [cx - u * 0.5, fy + u * 0.85], [cx - u * 0.92, fy + u * 0.05]]
  poly(ctx, face, FACE)
  poly(ctx, [[cx + u * 0.05, fy - u * 0.75], [cx + u * 0.82, fy - u * 0.75], [cx + u * 0.92, fy + u * 0.05], [cx + u * 0.5, fy + u * 0.85], [cx, fy + u * 1.15], [cx + u * 0.08, fy + u * 0.55]], FACE_SHADE)
  poly(ctx, [[cx - u * 0.92, fy + u * 0.05], [cx - u * 0.55, fy + u * 0.45], [cx - u * 0.5, fy + u * 0.85]], 'rgba(120,100,160,0.18)')
  path(ctx, face)
  ctx.strokeStyle = INK
  ctx.lineWidth = edge
  ctx.stroke()

  // cheek glyphs (brighter when happy)
  ctx.globalAlpha = s.emotion === 'happy' ? 1 : 0.75
  both((side) => {
    const gx = cx + side * u * 0.55
    poly(ctx, [[gx - u * 0.09, fy + u * 0.48], [gx + u * 0.09, fy + u * 0.48], [gx, fy + u * 0.62]], S)
    poly(ctx, [[gx + side * u * 0.12, fy + u * 0.5], [gx + side * u * 0.2, fy + u * 0.5], [gx + side * u * 0.16, fy + u * 0.57]], S)
  })
  ctx.globalAlpha = 1

  // eyes
  const ey = fy + u * 0.18
  both((side) => eye(ctx, cx + side * u * 0.46, ey, u, side, s, c, look, blinkK))

  // brows: thin angular shards, angle follows emotion
  const browTilt = s.emotion === 'worried' || s.emotion === 'sad' ? 0.35 : s.emotion === 'happy' ? -0.1 : thinking ? -0.15 : 0
  both((side) => {
    const lift = (curious && side === 1 ? -u * 0.1 : 0) + (thinking ? -u * 0.06 : 0)
    const bx = cx + side * u * 0.48
    const by = ey - u * 0.42 + lift
    const a: Pt = [bx - side * u * 0.26, by + side * side * browTilt * u * 0.12]
    const b: Pt = [bx + side * u * 0.3, by - browTilt * u * 0.12 - u * 0.06]
    poly(ctx, [a, b, [b[0] - side * u * 0.08, b[1] + u * 0.06], [a[0], a[1] + u * 0.05]], INK)
  })

  // nose: a tiny facet
  poly(ctx, [[cx + u * 0.02, fy + u * 0.52], [cx + u * 0.09, fy + u * 0.62], [cx, fy + u * 0.63]], FACE_SHADE)

  mouth(ctx, cx, fy + u * 0.84, u, s)

  // front hair: forehead cap with a jagged edge + one bang shard on the left
  poly(ctx, [[cx - u * 0.98, fy - u * 0.05], [cx - u * 0.95, fy - u * 0.85], [cx - u * 0.2, fy - u * 1.15], [cx + u * 0.7, fy - u * 0.95], [cx + u * 1.0, fy - u * 0.15], [cx + u * 0.82, fy - u * 0.3], [cx + u * 0.62, fy - u * 0.5], [cx + u * 0.35, fy - u * 0.32], [cx + u * 0.15, fy - u * 0.55], [cx - u * 0.15, fy - u * 0.3], [cx - u * 0.4, fy - u * 0.55], [cx - u * 0.72, fy - u * 0.3]], P, edge)
  poly(ctx, [[cx + u * 0.15, fy - u * 1.08], [cx + u * 0.7, fy - u * 0.95], [cx + u * 1.0, fy - u * 0.15], [cx + u * 0.82, fy - u * 0.3], [cx + u * 0.62, fy - u * 0.5], [cx + u * 0.35, fy - u * 0.32], [cx + u * 0.15, fy - u * 0.55]], SHADE)
  poly(ctx, [[cx - u * 0.95, fy - u * 0.85], [cx - u * 0.2, fy - u * 1.15], [cx - u * 0.5, fy - u * 0.75]], LIT)
  shard(ctx, [cx - u * 0.55, fy - u * 0.75], [cx - u * 0.1, fy - u * 0.75], tip(-1.02, 0.42, 1), P, edge)

  ctx.restore() // head transform

  // ---- extras ----
  if (sleeping) {
    ctx.fillStyle = S
    ctx.font = `700 ${Math.round(h * 0.07)}px monospace`
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.4 + i * 0.5) % 1
      ctx.globalAlpha = 1 - k
      ctx.fillText('z', cx + u * 1.2 + k * u * 0.8, fy - u * 0.6 - k * h * 0.12)
    }
    ctx.globalAlpha = 1
  } else if (thinking) {
    for (let i = 0; i < 3; i++) {
      const a = t * 2.2 + (i * Math.PI * 2) / 3
      const x = cx + Math.cos(a) * u * 1.25
      const y = fy - u * 1.55 + Math.sin(a) * u * 0.25
      const r = u * 0.1
      ctx.globalAlpha = Math.sin(a) < 0 ? 0.5 : 1
      poly(ctx, [[x, y - r], [x + r * 0.7, y], [x, y + r], [x - r * 0.7, y]], S)
    }
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

/** Mirror helper: runs `fn(side)` for the left (-1) and right (1) half. */
function both(fn: (side: -1 | 1) => void): void {
  fn(-1)
  fn(1)
}
