import type { MascotInputs } from '@shared/mascot'
import type { HoloColors } from './HologramLayer'
import { BONES, GROUND, HIP_X, SHARD_DIMS, SHOULDER, hipHeight, solveLegs, solveLimb, type Rig, type Vec } from '@shared/rig'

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

/** Per-frame line weights and rim colour (set at the start of every draw; drawing is synchronous). */
const LINE = { outer: 1, inner: 1, glow: '#7df' }

/** Closed path; `round` smooths every corner with quadratic curves through the edge midpoints. */
function path(ctx: Ctx, pts: Pt[], round = false): void {
  ctx.beginPath()
  if (!round) {
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
    ctx.closePath()
    return
  }
  const n = pts.length
  const mid = (i: number): Pt => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2]
  const m0 = mid(n - 1)
  ctx.moveTo(m0[0], m0[1])
  for (let i = 0; i < n; i++) {
    const m = mid(i)
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1])
  }
  ctx.closePath()
}

function poly(ctx: Ctx, pts: Pt[], fill: string, edge?: number, round = false): void {
  path(ctx, pts, round)
  ctx.fillStyle = fill
  ctx.fill()
  if (edge) {
    ctx.strokeStyle = INK
    ctx.lineWidth = edge
    ctx.stroke()
  }
}

/** Soft rim glow along one edge (the lower-right side, per the light rule). */
function rim(ctx: Ctx, a: Pt, b: Pt, width: number): void {
  ctx.save()
  ctx.strokeStyle = LINE.glow
  ctx.globalAlpha = 0.55
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  ctx.lineTo(b[0], b[1])
  ctx.stroke()
  ctx.restore()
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
  rim(ctx, b, tip, edge * 0.7)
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
 * A tapered limb segment from `a` to `b` (half-widths `w0` at a, `w1` at b) with rounded ends. Light rule: the
 * lower-right side is shaded and gets a thin rim glow, the upper-left a faint highlight.
 */
function segment(ctx: Ctx, a: Pt, b: Pt, w0: number, w1: number, fill: string, edge: number): void {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const an = Math.atan2(ny, nx)
  const capsule = (): void => {
    ctx.beginPath()
    ctx.moveTo(a[0] + nx * w0, a[1] + ny * w0)
    ctx.lineTo(b[0] + nx * w1, b[1] + ny * w1)
    ctx.arc(b[0], b[1], w1, an, an - Math.PI, true)
    ctx.lineTo(a[0] - nx * w0, a[1] - ny * w0)
    ctx.arc(a[0], a[1], w0, an - Math.PI, an - 2 * Math.PI, true)
    ctx.closePath()
  }
  capsule()
  ctx.fillStyle = fill
  ctx.fill()
  const k = nx + ny >= 0 ? 1 : -1 // the normal side facing right / down
  ctx.save()
  capsule()
  ctx.clip()
  poly(ctx, [a, b, [b[0] + k * nx * w1 * 2, b[1] + k * ny * w1 * 2], [a[0] + k * nx * w0 * 2, a[1] + k * ny * w0 * 2]], SHADE)
  poly(ctx, [a, b, [b[0] - k * nx * w1 * 2, b[1] - k * ny * w1 * 2], [a[0] - k * nx * w0 * 2, a[1] - k * ny * w0 * 2]], 'rgba(255,255,255,0.07)')
  ctx.restore()
  capsule()
  ctx.strokeStyle = INK
  ctx.lineWidth = edge
  ctx.stroke()
  rim(ctx, [a[0] + k * nx * w0, a[1] + k * ny * w0], [b[0] + k * nx * w1, b[1] + k * ny * w1], LINE.inner)
}

/** Leg: tapered thigh + shin and a slim boot. Joint positions are in px relative to the pelvis. */
function drawLeg(ctx: Ctx, hip: Pt, knee: Pt, ankle: Pt, u: number, S: string, edge: number): void {
  const D = SHARD_DIMS
  segment(ctx, hip, knee, (D.thighTop / 2) * u, (D.thighBottom / 2) * u, INK_LIT, edge)
  segment(ctx, knee, ankle, (D.thighBottom / 2) * u * 0.95, (D.shin / 2) * u, INK, edge)
  const [x, y] = ankle
  const bt = BONES.boot * u
  const hw = (D.boot / 2) * u
  const top = y - u * 0.08
  // boot: shaft + a short toe wedge, rounded; secondary cuff on top
  poly(ctx, [[x - hw * 0.8, top], [x + hw * 0.8, top], [x + hw * 0.9, y + bt * 0.5], [x + hw * 1.9, y + bt], [x - hw, y + bt]], INK, edge, true)
  poly(ctx, [[x + hw * 0.9, y + bt * 0.5], [x + hw * 1.9, y + bt], [x - hw, y + bt]], SHADE)
  poly(ctx, [[x - hw * 0.82, top], [x + hw * 0.82, top], [x + hw * 0.84, top + u * 0.06], [x - hw * 0.84, top + u * 0.06]], S)
}

/** Arm: tapered sleeve + forearm with a cuff stripe and a small pale diamond hand. Positions in px in the torso frame. */
function drawArm(ctx: Ctx, sh: Pt, elbow: Pt, hand: Pt, u: number, S: string, edge: number): void {
  const D = SHARD_DIMS
  segment(ctx, sh, elbow, (D.upperArm / 2) * u, (D.upperArm / 2) * u * 0.8, INK_LIT, edge)
  segment(ctx, elbow, hand, (D.foreArm / 2) * u * 1.15, (D.foreArm / 2) * u, INK, edge)
  const dx = hand[0] - elbow[0]
  const dy = hand[1] - elbow[1]
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const cuff: Pt = [hand[0] - ux * u * 0.06, hand[1] - uy * u * 0.06]
  segment(ctx, [cuff[0] - ux * u * 0.07, cuff[1] - uy * u * 0.07], cuff, u * 0.075, u * 0.075, S, edge * 0.6)
  const r = u * 0.1
  poly(ctx, [[hand[0] + ux * r * 1.1, hand[1] + uy * r * 1.1], [hand[0] - uy * r * 0.8, hand[1] + ux * r * 0.8], [hand[0] - ux * r * 0.2, hand[1] - uy * r * 0.2], [hand[0] + uy * r * 0.8, hand[1] - ux * r * 0.8]], FACE, edge * 0.7, true)
}

/**
 * Original faceted netrunner girl, full body: flat two-tone polygon shards, a swept blade crest, cat-eye liner,
 * cheek glyphs, an ear fin, long coat tails and boots. Limbs follow `rig` (phase 29); the canvas is `w` x `h` with
 * the soles at `GROUND * h`. Hair/iris/panel colours come from the active theme tokens. See docs/mascot-style.md.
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
  pokeAge: number,
  rig: Rig
): void {
  const sleeping = s.state === 'sleeping'
  const thinking = s.state === 'thinking'
  const curious = s.emotion === 'curious'
  const D = SHARD_DIMS
  const u = w * D.unit
  const px = w * D.axisX
  LINE.outer = Math.max(1.2, u * D.outline)
  LINE.inner = Math.max(0.7, u * D.inner)
  LINE.glow = c.glow
  const edge = LINE.outer
  const ein = LINE.inner
  const bob = Math.sin(t * (sleeping ? 0.8 : 1.6)) * u * 0.03
  const wobble = pokeAge < 0.6 ? Math.sin((pokeAge / 0.6) * Math.PI * 4) * (1 - pokeAge / 0.6) * 0.08 : 0
  const tilt = look.x * 0.05 + wobble + rig.head + (sleeping ? 0.12 : 0) + (s.emotion === 'worried' ? -0.04 : 0) + (curious ? 0.1 : 0)
  const sway = Math.sin(t * 1.3)
  const hh = hipHeight(rig)
  const hipY = h * GROUND - hh * u - rig.lift * u
  const T = BONES.torso * u
  // Frame of the torso: origin at the shoulder centre.
  const fyN = D.faceY * u + bob // face centre (head frame origin) above the shoulders
  const hs = D.headScale
  const blinkK = blink > 0 ? Math.abs(1 - blink * 2) : 1
  const P = c.primary
  const S = c.secondary
  const legs = solveLegs(rig)
  const toPx = (v: { x: number; y: number }): Pt => [v.x * u, v.y * u]

  ctx.save()
  ctx.lineJoin = 'miter'

  // ---- legs + coat tails (pelvis frame, not leaned) ----
  ctx.save()
  ctx.translate(px, hipY)
  drawLeg(ctx, [-HIP_X * u, 0], toPx(legs.L.knee), toPx(legs.L.ankle), u, S, edge)
  drawLeg(ctx, [HIP_X * u, 0], toPx(legs.R.knee), toPx(legs.R.ankle), u, S, edge)
  const tail = Math.min(1.35, hh - 0.3) * u
  both((side) => {
    const swing = (rig.coat * 0.25 + Math.sin(t * 1.9 + side) * 0.04) * u
    const tip: Pt = [side * 0.46 * u + swing, tail]
    shard(ctx, [side * 0.1 * u, -0.2 * u], [side * 0.4 * u, -0.18 * u], tip, INK, ein)
    poly(ctx, [[side * 0.4 * u, -0.18 * u], [tip[0], tip[1]], [side * 0.4 * u - side * 0.06 * u + swing * 0.9, tail - 0.3 * u]], P)
  })
  ctx.restore()

  // ---- torso frame: leans around the hip ----
  ctx.save()
  ctx.translate(px, hipY - T)
  ctx.rotate(rig.lean)

  // neck (slim), drawn first so the head and collar cover its ends
  poly(ctx, [[-D.neckHalf * u, fyN + u * 0.4], [D.neckHalf * u, fyN + u * 0.4], [D.neckHalf * 1.2 * u, u * 0.06], [-D.neckHalf * 1.2 * u, u * 0.06]], FACE_SHADE)

  // ---- torso: shoulders 1.0u tapering to a 0.6u waist, hips 0.68u ----
  const sh2 = (D.shoulders / 2) * u
  const wa = (D.waist / 2) * u
  const hp = (D.hips / 2) * u
  const wy = T * 0.72
  const torso: Pt[] = [[-sh2, 0], [-0.2 * u, -0.06 * u], [0.2 * u, -0.06 * u], [sh2, 0], [wa, wy], [hp, T], [-hp, T], [-wa, wy]]
  poly(ctx, torso, INK, edge, true)
  ctx.save()
  path(ctx, torso, true)
  ctx.clip()
  poly(ctx, [[-sh2, 0], [-0.2 * u, -0.06 * u], [-0.04 * u, T], [-hp, T], [-wa, wy]], INK_LIT)
  // diagonal chest panel (the only panel)
  poly(ctx, [[-0.4 * u, 0.04 * u], [-0.14 * u, -0.04 * u], [0.34 * u, T], [0.06 * u, T]], P, ein)
  poly(ctx, [[-0.14 * u, -0.04 * u], [0.34 * u, T], [0.22 * u, T], [-0.22 * u, 0.02 * u]], SHADE)
  // lower-right side is shaded
  poly(ctx, [[0.2 * u, -0.06 * u], [sh2, 0], [wa, wy], [hp, T], [0.3 * u, T]], 'rgba(0,0,0,0.22)')
  ctx.restore()
  rim(ctx, [sh2, 0.02 * u], [wa, wy], ein * 1.2)
  rim(ctx, [wa, wy], [hp, T], ein * 1.2)
  // waist band with a small accent
  poly(ctx, [[-wa - 0.01 * u, wy - 0.08 * u], [wa + 0.01 * u, wy - 0.08 * u], [wa + 0.02 * u, wy + 0.06 * u], [-wa - 0.02 * u, wy + 0.06 * u]], INK, ein)
  poly(ctx, [[-wa, wy - 0.06 * u], [-0.02 * u, wy - 0.06 * u], [-0.08 * u, wy + 0.04 * u], [-wa - 0.01 * u, wy + 0.04 * u]], S)
  // slim high collar
  both((side) => {
    poly(ctx, [[side * u * 0.1, u * 0.08], [side * u * 0.38, u * 0.04], [side * u * 0.26, -u * 0.3]], INK, ein)
    poly(ctx, [[side * u * 0.26, -u * 0.3], [side * u * 0.3, -u * 0.16], [side * u * 0.17, u * 0.03], [side * u * 0.14, u * 0.03]], S)
  })

  // ---- arms (shoulder joints just outside the torso) ----
  both((side) => {
    const sh: Vec = { x: side * SHOULDER.x, y: SHOULDER.y }
    const l = side === -1 ? rig.armL : rig.armR
    const { mid, end } = solveLimb(sh, l, BONES.armUp, BONES.armLo)
    drawArm(ctx, toPx(sh), toPx(mid), toPx(end), u, S, ein * 1.4)
  })
  // pauldrons (asymmetric, 1.3u across in total)
  shard(ctx, [-u * 0.66, u * 0.22], [-u * 0.3, u * 0.0], [-u * 0.7, -u * 0.2], P, ein * 1.4)
  shard(ctx, [u * 0.3, u * 0.0], [u * 0.66, u * 0.22], [u * 0.7, -u * 0.16], P, ein * 1.4)

  // ---- head (tilts around the neck; drawn in the phase 27 face units, scaled down by `hs`) ----
  ctx.save()
  ctx.translate(0, fyN + u * 0.6)
  ctx.rotate(tilt)
  ctx.translate(0, -u * 0.6)
  ctx.scale(hs, hs)
  drawHead(ctx, u, hs, s, c, t, look, blinkK, sway, thinking, curious)
  ctx.restore() // head transform

  // ---- extras ----
  if (sleeping) {
    ctx.fillStyle = S
    ctx.font = `700 ${Math.round(u * 0.4)}px monospace`
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.4 + i * 0.5) % 1
      ctx.globalAlpha = 1 - k
      ctx.fillText('z', u * 0.7 + k * u * 0.5, fyN - u * 0.45 - k * u * 0.6)
    }
    ctx.globalAlpha = 1
  } else if (thinking) {
    for (let i = 0; i < 3; i++) {
      const a = t * 2.2 + (i * Math.PI * 2) / 3
      const x = Math.cos(a) * u * 0.85
      const y = fyN - u * 0.95 + Math.sin(a) * u * 0.2
      const r = u * 0.08
      ctx.globalAlpha = Math.sin(a) < 0 ? 0.5 : 1
      poly(ctx, [[x, y - r], [x + r * 0.7, y], [x, y + r], [x - r * 0.7, y]], S)
    }
    ctx.globalAlpha = 1
  }
  ctx.restore() // torso frame
  ctx.restore()
}

/**
 * The head, in the phase 27 face units (face about 1.84u wide); the caller scales the context by `hs` so it ends up
 * about 1.0u wide. Origin is the face centre. Curves only on the face outline; hair, eyes and shards stay angular.
 */
function drawHead(ctx: Ctx, u: number, hs: number, s: MascotInputs, c: HoloColors, t: number, look: { x: number; y: number }, blinkK: number, sway: number, thinking: boolean, curious: boolean): void {
  const cx = 0
  const fy = 0
  const edge = LINE.outer / hs
  const ein = LINE.inner / hs
  const P = c.primary
  const S = c.secondary

  // back crest: blade shards swept up and back to the right; tips sway (squeezed so the hair is <= 1.9u wide)
  const tip = (x: number, y: number, k: number): Pt => [cx + u * (x + sway * 0.07 * k), fy + u * (y + Math.cos(t * 1.1 + k) * 0.04 * k)]
  ctx.save()
  ctx.scale(0.75, 0.82)
  ctx.shadowColor = c.glow
  ctx.shadowBlur = 12
  poly(ctx, [[cx - u * 0.9, fy - u * 0.4], [cx, fy - u * 1.15], [cx + u * 1.0, fy - u * 0.2], [cx + u * 0.8, fy + u * 0.4]], INK)
  ctx.shadowBlur = 0
  const at = (x: number, y: number): Pt => [cx + u * x, fy + u * y]
  // deep layer: dark slabs give the crest its mass
  slab(ctx, at(0.2, -0.9), at(1.0, 0.6), tip(2.3, 1.15, 2.5), tip(2.55, -0.35, 3), P, ein, true)
  slab(ctx, at(-0.5, -1.0), at(0.9, -0.4), tip(2.4, -1.3, 3), tip(1.7, -2.35, 3), P, ein, true)
  slab(ctx, at(-0.95, 0.0), at(-0.9, -0.7), tip(-1.55, -0.6, 2), tip(-1.4, 1.95, 2), P, ein, true)
  // front layer: two-tone blades
  shard(ctx, at(-0.95, -0.2), at(-0.7, 0.4), tip(-1.25, 2.1, 2), P, ein)
  shard(ctx, at(-0.95, -0.55), at(-0.3, -1.05), tip(-1.05, -2.2, 2.5), P, ein)
  shard(ctx, at(-0.4, -1.05), at(0.35, -1.0), tip(0.75, -2.55, 3), P, ein)
  shard(ctx, at(0.1, -1.0), at(0.75, -0.75), tip(2.05, -1.95, 3), P, ein)
  shard(ctx, at(0.5, -0.8), at(0.95, -0.2), tip(2.6, -0.85, 3), P, ein)
  shard(ctx, at(0.75, -0.35), at(0.95, 0.4), tip(2.35, 0.55, 2.5), P, ein)
  // detached fragments drifting off the crest
  const frag = (x: number, y: number, r: number, ph: number): void => {
    const fx = cx + u * (x + Math.sin(t * 0.9 + ph) * 0.08)
    const fyy = fy + u * (y + Math.cos(t * 1.2 + ph) * 0.08)
    shard(ctx, [fx - u * r, fyy], [fx, fyy + u * r * 0.7], [fx + u * r * 1.2, fyy - u * r], P, ein)
  }
  frag(2.75, -1.6, 0.18, 0)
  frag(-1.75, -1.4, 0.13, 2)
  frag(2.85, 0.15, 0.12, 4)
  ctx.restore()

  // ear fin (glows while thinking)
  ctx.shadowColor = S
  ctx.shadowBlur = thinking ? 10 + Math.sin(t * 6) * 6 : 0
  poly(ctx, [[cx + u * 0.85, fy + u * 0.05], [cx + u * 0.9, fy + u * 0.5], [cx + u * 1.45, fy - u * 0.35]], S, ein)
  ctx.shadowBlur = 0

  // faceted face: lit left half, shaded right half, soft outer contour
  const face: Pt[] = [[cx - u * 0.82, fy - u * 0.75], [cx + u * 0.82, fy - u * 0.75], [cx + u * 0.92, fy + u * 0.05], [cx + u * 0.5, fy + u * 0.85], [cx, fy + u * 1.15], [cx - u * 0.5, fy + u * 0.85], [cx - u * 0.92, fy + u * 0.05]]
  ctx.save()
  path(ctx, face, true)
  ctx.clip()
  poly(ctx, face, FACE)
  poly(ctx, [[cx + u * 0.05, fy - u * 0.75], [cx + u * 0.82, fy - u * 0.75], [cx + u * 0.92, fy + u * 0.05], [cx + u * 0.5, fy + u * 0.85], [cx, fy + u * 1.15], [cx + u * 0.08, fy + u * 0.55]], FACE_SHADE)
  poly(ctx, [[cx - u * 0.92, fy + u * 0.05], [cx - u * 0.55, fy + u * 0.45], [cx - u * 0.5, fy + u * 0.85]], 'rgba(120,100,160,0.18)')
  ctx.restore()
  path(ctx, face, true)
  ctx.strokeStyle = INK
  ctx.lineWidth = edge
  ctx.stroke()
  rim(ctx, [cx + u * 0.9, fy + u * 0.1], [cx + u * 0.52, fy + u * 0.82], ein * 1.2)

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
  shard(ctx, [cx - u * 0.55, fy - u * 0.75], [cx - u * 0.1, fy - u * 0.75], tip(-1.02, 0.42, 1), P, ein)
}

/** Mirror helper: runs `fn(side)` for the left (-1) and right (1) half. */
function both(fn: (side: -1 | 1) => void): void {
  fn(-1)
  fn(1)
}
