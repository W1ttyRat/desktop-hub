import { describe, expect, it } from 'vitest'
import { paletteChip } from './paletteChip'

describe('paletteChip', () => {
  it('maps groups to a type chip', () => {
    expect(paletteChip('Project')).toBe('project')
    expect(paletteChip('Session')).toBe('session')
    for (const g of ['Go', 'Theme', 'Mascot', 'Script']) expect(paletteChip(g)).toBe('command')
  })
})
