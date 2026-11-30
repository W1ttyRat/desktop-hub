import { describe, expect, it } from 'vitest'
import { CARD_FIELDS, defaultCardPrefs, moveField, sanitizeCardPrefs, setFieldShown } from './cardPrefs'
import { DEFAULT_LIST_SETTINGS, sanitizeListSettings } from './projectList'

const ids = (p: { fields: { id: string }[] }): string[] => p.fields.map((f) => f.id)

describe('card preferences', () => {
  it('garbage gives the defaults', () => {
    expect(sanitizeCardPrefs(null)).toEqual(defaultCardPrefs())
    expect(sanitizeCardPrefs({ view: 'tiles', size: 9, fields: 'x' })).toEqual(defaultCardPrefs())
  })

  it('keeps the saved order, drops unknown and double fields, appends missing ones', () => {
    const p = sanitizeCardPrefs({
      view: 'list',
      size: 'l',
      fields: [{ id: 'buttons' }, { id: 'old' }, { id: 'branch', shown: false }, { id: 'buttons', shown: false }]
    })
    expect(p.view).toBe('list')
    expect(p.size).toBe('l')
    expect(ids(p).slice(0, 2)).toEqual(['buttons', 'branch'])
    expect(p.fields.slice(0, 2).map((f) => f.shown)).toEqual([true, false])
    expect([...ids(p)].sort()).toEqual([...CARD_FIELDS].sort())
  })

  it('moves a field and stops at the ends', () => {
    const d = defaultCardPrefs()
    expect(ids(moveField(d, 'idle', -1)).slice(0, 2)).toEqual(['idle', 'path'])
    expect(moveField(d, 'path', -1)).toBe(d)
    expect(moveField(d, 'buttons', 1)).toBe(d)
  })

  it('hides one field', () => {
    expect(setFieldShown(defaultCardPrefs(), 'activity', false).fields.filter((f) => !f.shown).map((f) => f.id)).toEqual(['activity'])
  })

  it('is part of the list settings, also for settings saved before it existed', () => {
    const { cards: _gone, ...old } = DEFAULT_LIST_SETTINGS
    expect(sanitizeListSettings(old).cards).toEqual(defaultCardPrefs())
    expect(sanitizeListSettings({ cards: { view: 'list' } }).cards.view).toBe('list')
  })
})
