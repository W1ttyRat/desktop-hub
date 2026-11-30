/** Phases 42-43: Shard's standing model keeps being drawn when the walking or seated model cannot load or draw. */
import { Live2dMotion } from '@shared/mascot/live2d'
import { initialMascot } from '@shared/mascot/mascot'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { drawLive2d, live2dStatus, type Live2dDraw } from './live2dPlayer'

/** Which models load, and which one throws when drawn with parameters (measuring draws with none). */
const models = vi.hoisted(() => ({ load: ['shard', 'volt'], broken: '' }))
vi.mock('./loadModel', () => ({
  loadModel: async (id: string) => {
    if (!models.load.includes(id)) throw new Error(`missing ${id}`)
    const render = (params: object): void => {
      if (id === models.broken && Object.keys(params).length > 0) throw new Error(`broken ${id}`)
    }
    return { canvas: { width: 0, height: 0 }, modelW: 100, modelH: 200, render, resize() {}, destroy() {} }
  }
}))

/** A 2D context that reads back as fully opaque, so measuring finds a figure. */
const ctx = {
  save() {},
  restore() {},
  translate() {},
  rotate() {},
  scale() {},
  drawImage() {},
  clearRect() {},
  getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) })
}
vi.stubGlobal('window', { screenX: 0, screenY: 0 })
vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) })
afterAll(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const draw = (now: number): Live2dDraw => ({
  char: 'shard',
  inputs: initialMascot,
  clip: 'walk',
  rate: 1,
  motion: { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 },
  width: 100,
  bleed: 0,
  size: 200,
  dpr: 1,
  now,
  jumping: false
})

describe('drawLive2d', () => {
  it('walks and sits on the standing model when its other models fail to load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const target = ctx as unknown as CanvasRenderingContext2D
    let now = 1
    expect(drawLive2d(target, draw(now))).toBe('loading')
    await vi.waitFor(() => expect(drawLive2d(target, draw((now += 0.016)))).toBe('shard'))
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(2))
    expect(drawLive2d(target, draw((now += 0.016)))).toBe('shard')
    expect(drawLive2d(target, { ...draw((now += 0.016)), clip: 'perch' })).toBe('shard')
    expect(live2dStatus('shard')).toBe('ready')
  })

  it('gives no seated motion to a standing model drawing a perch clip', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const step = vi.spyOn(Live2dMotion.prototype, 'step')
    const target = ctx as unknown as CanvasRenderingContext2D
    let now = 100
    for (const char of ['shard', 'volt'] as const) {
      await vi.waitFor(() => expect(drawLive2d(target, { ...draw((now += 0.016)), char })).toBe(char))
      for (const clip of ['perch', 'perch_music'] as const) {
        step.mockClear()
        expect(drawLive2d(target, { ...draw((now += 0.016)), char, clip })).toBe(char)
        expect(step).toHaveBeenCalledOnce()
        expect(step.mock.calls[0][0].sit).toBeUndefined()
      }
    }
  })

  it.each([
    ['walk', 'shard-walk', 'render'],
    ['perch', 'shard-sit', 'render'],
    ['walk', 'shard-walk', 'drawImage']
  ] as const)('draws the standing model at once when the %s model %s throws in %s', async (clip, id, where) => {
    vi.resetModules()
    models.load = ['shard', id]
    const player = await import('./live2dPlayer')
    const { Live2dMotion: Motion } = await import('@shared/mascot/live2d')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const step = vi.spyOn(Motion.prototype, 'step')
    let depth = 0
    let breakDraw = false
    const target = {
      ...ctx,
      save: () => void depth++,
      restore: () => void depth--,
      drawImage: () => {
        if (!breakDraw) return
        breakDraw = false
        throw new Error('drawImage')
      }
    } as unknown as CanvasRenderingContext2D
    let now = 1
    const next = (): Live2dDraw => ({ ...draw((now += 0.016)), clip })
    await vi.waitFor(() => expect(player.drawLive2d(target, next())).toBe(id))
    if (where === 'render') models.broken = id
    else breakDraw = true
    expect(player.drawLive2d(target, next())).toBe('shard')
    expect(step.mock.lastCall?.[0].sit).toBeUndefined()
    expect(depth).toBe(0)
    models.broken = ''
  })
})
