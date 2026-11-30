// Phase 57: turns the card's field list into rows; neighbouring chip fields share one wrapping row.
import type { CardField, CardFieldPref } from '@shared/projects/cardPrefs'

const CHIP_FIELDS: readonly CardField[] = ['idle', 'branch', 'changes']

export type CardBlock = { kind: 'chips'; fields: CardField[]; flags: boolean } | { kind: 'field'; field: CardField }

/**
 * `urgent` (needs you, failed, running) keeps the status chip even when it is switched off, so the state is never
 * told by colour alone. `flags` (manual, missing, ...) join the first chip row, or get a row of their own on top.
 */
export function cardBlocks(prefs: readonly CardFieldPref[], urgent: boolean, flags: boolean): CardBlock[] {
  const out: CardBlock[] = []
  for (const { id, shown } of prefs) {
    if (!shown && !(id === 'idle' && urgent)) continue
    if (!CHIP_FIELDS.includes(id)) {
      out.push({ kind: 'field', field: id })
      continue
    }
    const last = out[out.length - 1]
    if (last?.kind === 'chips') last.fields.push(id)
    else out.push({ kind: 'chips', fields: [id], flags: false })
  }
  if (flags) {
    const row = out.find((b) => b.kind === 'chips')
    if (row?.kind === 'chips') row.flags = true
    else out.unshift({ kind: 'chips', fields: [], flags: true })
  }
  return out
}
