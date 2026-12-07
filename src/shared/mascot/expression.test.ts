import { describe, expect, it } from 'vitest'
import { EXPRESSIONS, expressionFace } from './expression'
import { Live2dMotion } from './live2d'
import { initialMascot } from './mascot'

const settle = (char: 'volt' | 'shard', expression: (typeof EXPRESSIONS)[number] | null, calm = false): Record<string, number> => {
  const m = new Live2dMotion(char, () => 0.5)
  let out: Record<string, number> = {}
  for (let i = 0; i < 20; i++) out = m.step({ inputs: { ...initialMascot, expression }, dragX: 0, dragY: 0, walk: 0, calm }, 0.05)
  return out
}

describe('expressions', () => {
  it('each changes the face of Volt', () => {
    const base = settle('volt', null)
    for (const e of EXPRESSIONS) expect(settle('volt', e)).not.toEqual(base)
  })

  it('half-closes the eyes only on a deforming eyelid', () => {
    expect(settle('volt', 'sleepy').ParamEyeLOpen).toBeLessThan(0.6)
    expect(settle('shard', 'sleepy').ParamEyeLOpen).toBe(1)
  })

  it('gives a rig without arms no arm-rig parameters', () => {
    expect(settle('shard', 'shy')).not.toHaveProperty('ParamCheek')
  })

  it('keeps the head still in calm mode', () => {
    expect(expressionFace('proud', true)).not.toHaveProperty('headY')
    expect(expressionFace('proud', true)).toHaveProperty('smile')
  })
})
