import { describe, expect, it } from 'vitest'
import { createLimiter } from './limiter'

describe('createLimiter', () => {
  it('never runs more than max jobs at once and keeps the order', async () => {
    const run = createLimiter(2)
    let active = 0
    let peak = 0
    const order: number[] = []
    const job = (i: number) => async (): Promise<number> => {
      active++
      peak = Math.max(peak, active)
      order.push(i)
      await new Promise((r) => setTimeout(r, 5))
      active--
      return i
    }
    const out = await Promise.all([0, 1, 2, 3, 4].map((i) => run(job(i))))
    expect(out).toEqual([0, 1, 2, 3, 4])
    expect(order).toEqual([0, 1, 2, 3, 4])
    expect(peak).toBe(2)
  })
  it('a failing job does not block the queue', async () => {
    const run = createLimiter(1)
    const bad = run(() => Promise.reject(new Error('x')))
    const good = run(() => Promise.resolve(7))
    await expect(bad).rejects.toThrow('x')
    await expect(good).resolves.toBe(7)
  })
})
