import { describe, expect, it } from 'vitest'
import { extractEyes } from './aigaze'

const CW = 120
const CH = 160

/** One cell: transparent, a big cyan hair blob, two white eyes with a cyan iris and a dark pupil. */
function cell(withEyes: boolean): Uint8ClampedArray {
  const d = new Uint8ClampedArray(CW * CH * 4)
  const put = (x: number, y: number, r: number, g: number, b: number): void => {
    const i = (y * CW + x) * 4
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255
  }
  for (let y = 4; y < 30; y++) for (let x = 10; x < 110; x++) put(x, y, 0, 190, 255) // hair: far too big to be an iris
  for (let y = 30; y < 70; y++) for (let x = 20; x < 100; x++) put(x, y, 235, 225, 245) // skin
  if (withEyes)
    for (const cx of [40, 80]) {
      for (let y = 40; y < 56; y++) for (let x = cx - 10; x <= cx + 10; x++) put(x, y, 255, 255, 255) // sclera
      for (let y = 42; y < 54; y++) for (let x = cx - 6; x <= cx + 6; x++) put(x, y, 0, 190, 255) // iris
      put(cx, 48, 20, 20, 60) // pupil
    }
  return d
}

describe('extractEyes', () => {
  it('lifts the irises out of the body and reports the eye box', () => {
    const strip = cell(true)
    const r = extractEyes(strip, CW, CH, 1)
    const box = r.frames[0]
    expect(box).not.toBeNull()
    expect(box!.x).toBeLessThan(40)
    expect(box!.x + box!.w).toBeGreaterThan(80)
    const at = (x: number, y: number): number => (y * CW + x) * 4
    expect(r.iris[at(40, 48) + 3]).toBe(255) // iris layer has the iris (incl. the pupil)
    expect(strip[at(40, 48)]).toBeGreaterThan(200) // body shows sclera there now
    expect(strip[at(40, 48) + 2]).toBeGreaterThan(200)
    expect(r.clip[at(40, 45) + 3]).toBe(255) // eye opening allows the iris to slide
    expect(r.clip[at(5, 5) + 3]).toBe(0)
    expect(strip[at(60, 10)]).toBe(0) // the hair is untouched
  })

  it('returns null when there are no eyes (closed / turned away)', () => {
    const strip = cell(false)
    const before = Uint8ClampedArray.from(strip)
    const r = extractEyes(strip, CW, CH, 1)
    expect(r.frames[0]).toBeNull()
    expect(strip).toEqual(before)
  })
})
