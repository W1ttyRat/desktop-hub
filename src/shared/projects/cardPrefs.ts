// Phase 57: how project cards look (view, size, shown fields and their order). Pure; saved with the project list settings.

export const CARD_VIEWS = ['grid', 'list'] as const
export type CardView = (typeof CARD_VIEWS)[number]
export const CARD_SIZES = ['s', 'm', 'l'] as const
export type CardSize = (typeof CARD_SIZES)[number]
/** Card parts below the name row, in their default order. The name, status light and pin always show. */
export const CARD_FIELDS = ['path', 'idle', 'branch', 'changes', 'activity', 'buttons'] as const
export type CardField = (typeof CARD_FIELDS)[number]

export interface CardFieldPref {
  id: CardField
  shown: boolean
}

export interface CardPrefs {
  view: CardView
  size: CardSize
  /** Every field exactly once, in display order. */
  fields: CardFieldPref[]
}

export const defaultCardPrefs = (): CardPrefs => ({
  view: 'grid',
  size: 'm',
  fields: CARD_FIELDS.map((id) => ({ id, shown: true }))
})

/** Any stored or IPC value to valid card preferences; fields added since the save are appended, shown. */
export function sanitizeCardPrefs(raw: unknown): CardPrefs {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const d = defaultCardPrefs()
  const fields: CardFieldPref[] = []
  for (const f of Array.isArray(o.fields) ? o.fields : []) {
    const item = (typeof f === 'object' && f !== null ? f : {}) as Record<string, unknown>
    const id = CARD_FIELDS.find((x) => x === item.id)
    if (id && !fields.some((x) => x.id === id)) fields.push({ id, shown: item.shown !== false })
  }
  for (const f of d.fields) if (!fields.some((x) => x.id === f.id)) fields.push(f)
  return {
    view: CARD_VIEWS.find((v) => v === o.view) ?? d.view,
    size: CARD_SIZES.find((s) => s === o.size) ?? d.size,
    fields
  }
}

/** Move a field one step up (-1) or down (1). */
export function moveField(p: CardPrefs, id: CardField, step: -1 | 1): CardPrefs {
  const from = p.fields.findIndex((f) => f.id === id)
  const to = from + step
  if (from < 0 || to < 0 || to >= p.fields.length) return p
  const fields = [...p.fields]
  ;[fields[from], fields[to]] = [fields[to], fields[from]]
  return { ...p, fields }
}

export const setFieldShown = (p: CardPrefs, id: CardField, shown: boolean): CardPrefs => ({
  ...p,
  fields: p.fields.map((f) => (f.id === id ? { ...f, shown } : f))
})
