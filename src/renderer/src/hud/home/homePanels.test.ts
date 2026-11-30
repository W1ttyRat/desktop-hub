import { describe, expect, it } from 'vitest'
import { GRID_COLS, defaultLayout, sanitizeLayout, visibleItems, type PanelDef } from '@shared/ui/layout'
import { DASHBOARD_PANELS, PROJECTS_PANELS } from './homePanels'

const shown = (defs: PanelDef[]): string[] => visibleItems(defaultLayout(defs)).map((i) => i.id).sort()

describe('home panel catalog', () => {
  it('both pages offer the same panels', () => {
    expect(PROJECTS_PANELS.map((d) => d.id)).toEqual(DASHBOARD_PANELS.map((d) => d.id))
  })

  it('default places fit the grid and need no settling', () => {
    for (const defs of [PROJECTS_PANELS, DASHBOARD_PANELS]) {
      for (const it of visibleItems(defaultLayout(defs))) {
        const def = defs.find((d) => d.id === it.id)!
        expect(it).toEqual({ id: def.id, x: def.x, y: def.y, w: def.w, h: def.h })
        expect(it.x + it.w).toBeLessThanOrEqual(GRID_COLS)
      }
    }
    expect(shown(PROJECTS_PANELS)).toEqual(['attention', 'band', 'mascot', 'projects'])
  })

  it('a dashboard saved before phase 57 shows the same panels in the same places', () => {
    const old = [
      ['report', 0, 0, 6, 8], ['routines', 6, 0, 6, 8], ['usage', 0, 8, 7, 10], ['scratch', 7, 8, 5, 10],
      ['stat-usage', 0, 18, 4, 8], ['stat-activity', 4, 18, 4, 8], ['stat-tasks', 8, 18, 4, 8]
    ].map(([id, x, y, w, h]) => ({ id, x, y, w, h }))
    const l = sanitizeLayout({ v: 1, items: old, hidden: [] }, DASHBOARD_PANELS)
    expect(visibleItems(l)).toEqual(visibleItems(defaultLayout(DASHBOARD_PANELS)))
  })
})
