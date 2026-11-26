import { describe, expect, it } from 'vitest'
import { PAGE_LAYOUTS, toPageLayout } from './pageLayout'

describe('toPageLayout', () => {
  it('keeps every known layout', () => {
    for (const layout of PAGE_LAYOUTS) expect(toPageLayout(layout)).toBe(layout)
  })

  it('falls back to the command deck', () => {
    expect(toPageLayout(null)).toBe('deck')
    expect(toPageLayout('grid')).toBe('deck')
  })
})
