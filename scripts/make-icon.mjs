// Generates resources/icon.png (256x256): an original glowing hexagon mark. No external tools.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const S = 256
const px = Buffer.alloc(S * S * 4)
const hexDist = (x, y) => {
  // distance-like metric to a flat-top hexagon centered in the canvas
  const dx = Math.abs(x - S / 2) / (S / 2)
  const dy = Math.abs(y - S / 2) / (S / 2)
  return Math.max(dy / 0.866, (dx + dy / 1.732) / 1)
}
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const d = hexDist(x, y)
    const i = (y * S + x) * 4
    let r = 0, g = 0, b = 0, a = 0
    if (d < 0.86) { // body
      const t = d / 0.86
      r = 40 + 60 * t; g = 20 + 20 * t; b = 80 + 100 * t; a = 255
    }
    const ring = Math.abs(d - 0.8)
    if (ring < 0.05) { // violet rim
      const k = 1 - ring / 0.05
      r = Math.max(r, 165 * k + r * (1 - k)); g = Math.max(g, 107 * k); b = Math.max(b, 255 * k); a = 255
    }
    const core = Math.hypot(x - S / 2, y - S / 2) / (S / 2)
    if (core < 0.28) { // mint core
      const k = 1 - core / 0.28
      r = r * (1 - k) + 77 * k; g = g * (1 - k) + 255 * k; b = b * (1 - k) + 195 * k; a = 255
    }
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6
const raw = Buffer.alloc((S * 4 + 1) * S)
for (let y = 0; y < S; y++) px.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4)
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))
])
mkdirSync('resources', { recursive: true })
writeFileSync('resources/icon.png', png)
console.log('wrote resources/icon.png')
