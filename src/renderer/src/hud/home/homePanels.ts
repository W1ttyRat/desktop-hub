// Phase 57: one catalog of Home panels; the projects page and the dashboard differ only in what they show by default.
import type { PanelDef } from '@shared/ui/layout'

/** Size and smallest size of every panel, in grid cells. */
const CATALOG = {
  band: { title: 'Header band', w: 24, h: 5, minW: 8, minH: 4 },
  projects: { title: 'Projects', w: 18, h: 28, minW: 8, minH: 12 },
  mascot: { title: 'Mascot', w: 6, h: 16, minW: 5, minH: 10 },
  attention: { title: 'Attention list', w: 6, h: 12, minW: 5, minH: 6 },
  report: { title: 'Needs your attention', w: 12, h: 16, minW: 6, minH: 8 },
  routines: { title: 'Routines', w: 12, h: 16, minW: 6, minH: 8 },
  usage: { title: 'Usage', w: 14, h: 20, minW: 8, minH: 10 },
  scratch: { title: 'Scratch list', w: 10, h: 20, minW: 6, minH: 10 },
  'stat-usage': { title: 'Usage trend', w: 8, h: 16, minW: 6, minH: 10 },
  'stat-activity': { title: 'Activity', w: 8, h: 16, minW: 6, minH: 8 },
  'stat-tasks': { title: 'Tasks summary', w: 8, h: 16, minW: 6, minH: 10 }
}
export type HomePanelId = keyof typeof CATALOG

/** The page's own panels at their places; every other panel of the catalog is available but not shown. */
function pageDefs(placed: Partial<Record<HomePanelId, [x: number, y: number]>>): PanelDef[] {
  return (Object.keys(CATALOG) as HomePanelId[]).map((id) => {
    const at = placed[id]
    return { id, ...CATALOG[id], x: at?.[0] ?? 0, y: at?.[1] ?? 0, hidden: !at }
  })
}

export const PROJECTS_PANELS = pageDefs({ band: [0, 0], projects: [0, 5], mascot: [18, 5], attention: [18, 21] })

export const DASHBOARD_PANELS = pageDefs({
  report: [0, 0],
  routines: [12, 0],
  usage: [0, 16],
  scratch: [14, 16],
  'stat-usage': [0, 36],
  'stat-activity': [8, 36],
  'stat-tasks': [16, 36]
})
