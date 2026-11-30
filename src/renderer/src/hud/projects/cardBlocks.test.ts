import { describe, expect, it } from 'vitest'
import { defaultCardPrefs, setFieldShown } from '@shared/projects/cardPrefs'
import { cardBlocks } from './cardBlocks'

describe('card rows', () => {
  it('default order: path, one chip row, activity, buttons', () => {
    expect(cardBlocks(defaultCardPrefs().fields, false, false)).toEqual([
      { kind: 'field', field: 'path' },
      { kind: 'chips', fields: ['idle', 'branch', 'changes'], flags: false },
      { kind: 'field', field: 'activity' },
      { kind: 'field', field: 'buttons' }
    ])
  })

  it('keeps an urgent status even when the status field is off', () => {
    const off = setFieldShown(defaultCardPrefs(), 'idle', false).fields
    expect(cardBlocks(off, false, false)[1]).toMatchObject({ fields: ['branch', 'changes'] })
    expect(cardBlocks(off, true, false)[1]).toMatchObject({ fields: ['idle', 'branch', 'changes'] })
  })

  it('puts flags in the first chip row, or in a row of their own', () => {
    expect(cardBlocks(defaultCardPrefs().fields, false, true)[1]).toMatchObject({ flags: true })
    expect(cardBlocks([{ id: 'path', shown: true }], false, true)[0]).toEqual({ kind: 'chips', fields: [], flags: true })
  })
})
