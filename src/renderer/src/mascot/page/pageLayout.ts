/** Phase 67: which of the three Mascot page designs is shown. Stored in localStorage. */
export const PAGE_LAYOUTS = ['deck', 'bento', 'scan'] as const
export type PageLayout = (typeof PAGE_LAYOUTS)[number]

export const PAGE_LAYOUT_LABELS: Record<PageLayout, string> = {
  deck: 'Command deck',
  bento: 'Bento wall',
  scan: 'Anatomy scan'
}

const KEY = 'mascot.pageLayout'

export const toPageLayout = (v: unknown): PageLayout => PAGE_LAYOUTS.find((l) => l === v) ?? 'deck'

export function loadPageLayout(): PageLayout {
  try {
    return toPageLayout(localStorage.getItem(KEY))
  } catch {
    return 'deck'
  }
}

export function savePageLayout(layout: PageLayout): void {
  try {
    localStorage.setItem(KEY, layout)
  } catch {
    /* applies until the page is left */
  }
}
