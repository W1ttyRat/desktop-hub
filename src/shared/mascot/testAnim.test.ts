import { describe, expect, it } from 'vitest'
import { initialMascot } from './mascot'
import { ClipPlayback, clipFor } from './sprites'
import { TEST_ANIMS, applyTest, isTestAnim, leadIn } from './testAnim'

const clipOf = (anim: (typeof TEST_ANIMS)[number], base = initialMascot): string => {
  const s = applyTest(base, anim)
  return clipFor(s.state, s.emotion, s.pose).clip
}

describe('test animations', () => {
  it('shows each animation as its own clip, whatever the mascot was doing', () => {
    const busy = { ...initialMascot, state: 'sleeping' as const, emotion: 'sad' as const, pose: 'dance' as const }
    for (const anim of TEST_ANIMS) {
      const own: Partial<Record<string, string>> = { run: 'walk', wake: 'idle', watch: 'idle', point: 'think', perch_watch: 'perch', shy: 'idle', annoyed: 'idle', proud: 'idle', sleepy: 'idle' }
      const expected = own[anim] ?? anim
      expect(clipOf(anim, busy), anim).toBe(expected)
    }
  })

  it('plays the wake clip after its lead-in', () => {
    const p = new ClipPlayback()
    p.set('idle', 1, 0)
    p.set(clipOf(leadIn('wake').anim) as 'sleep', 1, 1)
    p.set(clipOf('wake') as 'idle', 1, 2)
    expect(p.at(2.1).clip).toBe('wake')
    expect(p.at(4).clip).toBe('idle')
  })

  it('keeps the saved sizes and accepts only known names', () => {
    expect(applyTest(initialMascot, 'walk').sizes).toBe(initialMascot.sizes)
    expect(isTestAnim('dance')).toBe(true)
    expect(isTestAnim('sit')).toBe(false)
    expect(isTestAnim(null)).toBe(false)
  })
})
