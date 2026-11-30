import { describe, expect, it } from 'vitest'
import { BOOT_STEPS, bootDuration, resolveMotion, revealFactor, shouldBoot } from './motion'

describe('resolveMotion', () => {
  it('is calm when either switch asks for it', () => {
    expect(resolveMotion({ calmSetting: false, reducedMotion: false })).toBe('full')
    expect(resolveMotion({ calmSetting: true, reducedMotion: false })).toBe('calm')
    expect(resolveMotion({ calmSetting: false, reducedMotion: true })).toBe('calm')
  })
})

describe('shouldBoot', () => {
  const ok = { startup: false, motion: 'full' as const, played: false }
  it('plays on a normal launch', () => expect(shouldBoot(ok)).toBe(true))
  it('skips on --startup, calm motion and a second time', () => {
    expect(shouldBoot({ ...ok, startup: true })).toBe(false)
    expect(shouldBoot({ ...ok, motion: 'calm' })).toBe(false)
    expect(shouldBoot({ ...ok, played: true })).toBe(false)
  })
})

describe('reveal', () => {
  it('parses and clamps the theme factor', () => {
    expect(revealFactor(' 1.3')).toBe(1.3)
    expect(revealFactor('')).toBe(1)
    expect(revealFactor('abc')).toBe(1)
    expect(revealFactor('9')).toBe(2)
    expect(revealFactor('0.01')).toBe(0.4)
  })
  it('scales the whole sequence', () => {
    expect(bootDuration(1)).toBe(BOOT_STEPS.end)
    expect(bootDuration(0.8)).toBe(1000)
  })
})
