import { describe, expect, it } from 'vitest'
import { claudeFeatures, FEATURES, usesClaude } from './features'

describe('feature registry', () => {
  it('flags the features that call the SDK', () => {
    expect(claudeFeatures()).toEqual(
      expect.arrayContaining(['sessions', 'persona-fresh', 'commit-message', 'quick-prompt', 'notes-to-claude'])
    )
  })
  it('routines and the attention report never use Claude', () => {
    expect(usesClaude('routines')).toBe(false)
    expect(usesClaude('report')).toBe(false)
  })
  it('every feature has a label', () => {
    for (const f of Object.values(FEATURES)) expect(f.label.length).toBeGreaterThan(0)
  })
})
