// Tests the rules for the outside-session settings.
import { describe, expect, it } from 'vitest'
import { requireWatch } from './outside'

describe('requireWatch', () => {
  it('keeps hooks only while the logs are watched', () => {
    expect(requireWatch({ watch: false, hooks: true })).toEqual({ watch: false, hooks: false })
    expect(requireWatch({ watch: true, hooks: true })).toEqual({ watch: true, hooks: true })
  })
})
