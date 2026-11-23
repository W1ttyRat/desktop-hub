import { describe, expect, it } from 'vitest'
import { SHARD_AXIS_FRAC, SHARD_UNIT_FRAC } from '@shared/sprites'
import { AXIS_FRAC, UNIT_FRAC } from './art/drawShard'

describe('art constants copied into shared/sprites', () => {
  it('stay equal to the drawer', () => {
    expect(SHARD_UNIT_FRAC).toBe(UNIT_FRAC)
    expect(SHARD_AXIS_FRAC).toBe(AXIS_FRAC)
  })
})
