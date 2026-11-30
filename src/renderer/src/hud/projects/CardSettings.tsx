/** "Card view" part of the project list controls (phase 57): grid or list, card size, shown fields and their order. */
import {
  CARD_SIZES,
  CARD_VIEWS,
  defaultCardPrefs,
  moveField,
  setFieldShown,
  type CardField,
  type CardPrefs,
  type CardSize,
  type CardView
} from '@shared/projects/cardPrefs'

const VIEW_LABELS: Record<CardView, string> = { grid: 'Grid', list: 'Compact list' }
const SIZE_LABELS: Record<CardSize, string> = { s: 'Small', m: 'Medium', l: 'Large' }
const FIELD_LABELS: Record<CardField, string> = {
  path: 'Folder path',
  idle: 'Status and idle days',
  branch: 'Branch',
  changes: 'Changes (changed, ahead, behind)',
  activity: 'Activity, 7 days',
  buttons: 'Buttons'
}

interface Props {
  cards: CardPrefs
  onChange: (cards: CardPrefs) => void
}

export function CardSettings({ cards, onChange }: Props): React.JSX.Element {
  return (
    <div className="card-settings" data-testid="card-settings">
      <span className="chip-set" role="group" aria-label="View">
        {CARD_VIEWS.map((v) => (
          <button key={v} type="button" className="chip toggle" data-testid={`card-view-${v}`} aria-pressed={cards.view === v} onClick={() => onChange({ ...cards, view: v })}>
            {VIEW_LABELS[v]}
          </button>
        ))}
      </span>
      <span className="chip-set" role="group" aria-label="Card size">
        {CARD_SIZES.map((s) => (
          <button key={s} type="button" className="chip toggle" data-testid={`card-size-${s}`} aria-pressed={cards.size === s} onClick={() => onChange({ ...cards, size: s })}>
            {SIZE_LABELS[s]}
          </button>
        ))}
      </span>
      <ol className="card-field-list" aria-label="Card fields, in order">
        {cards.fields.map((f, i) => (
          <li key={f.id} data-field={f.id}>
            <label className="check-inline">
              <input type="checkbox" data-testid={`card-field-${f.id}`} checked={f.shown} onChange={(e) => onChange(setFieldShown(cards, f.id, e.target.checked))} />
              {FIELD_LABELS[f.id]}
            </label>
            <button type="button" className="btn small" data-testid={`card-up-${f.id}`} aria-label={`Move ${FIELD_LABELS[f.id]} up`} disabled={i === 0} onClick={() => onChange(moveField(cards, f.id, -1))}>
              ↑
            </button>
            <button type="button" className="btn small" data-testid={`card-down-${f.id}`} aria-label={`Move ${FIELD_LABELS[f.id]} down`} disabled={i === cards.fields.length - 1} onClick={() => onChange(moveField(cards, f.id, 1))}>
              ↓
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="btn small" data-testid="card-reset" onClick={() => onChange(defaultCardPrefs())}>
        Reset card view
      </button>
    </div>
  )
}
