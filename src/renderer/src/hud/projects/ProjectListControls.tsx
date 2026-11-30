// Sort menu, filter chips, inactive threshold and card view of the project list.
import { useState } from 'react'
import { CardSettings } from './CardSettings'
import {
  ACTIVITY_FILTERS,
  MAX_INACTIVE_DAYS,
  SORT_MODES,
  SOURCE_FILTERS,
  type ActivityFilter,
  type ProjectListSettings,
  type ProjectSort,
  type SourceFilter
} from '@shared/projects/projectList'

const ACTIVITY_LABELS: Record<ActivityFilter, string> = { all: 'All', active: 'Active', inactive: 'Inactive' }
const SOURCE_LABELS: Record<SourceFilter, string> = { all: 'Any source', documents: 'Documents', manual: 'Added by hand' }

interface Props {
  settings: ProjectListSettings
  hiddenCount: number
  onChange: (patch: Partial<ProjectListSettings>) => void
  onSort: (sort: ProjectSort) => void
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }): React.JSX.Element {
  return (
    <button type="button" className="chip toggle" aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  )
}

export function ProjectListControls({ settings: s, hiddenCount, onChange, onSort }: Props): React.JSX.Element {
  const [cardsOpen, setCardsOpen] = useState(false)
  const commitDays = (input: HTMLInputElement): void => {
    const days = Math.round(Number(input.value))
    if (days >= 1 && days <= MAX_INACTIVE_DAYS) onChange({ inactiveDays: days })
    else input.value = String(s.inactiveDays)
  }

  return (
    <div className="project-controls">
      <label>
        Sort
        <select value={s.sort} onChange={(e) => onSort(e.target.value as ProjectSort)}>
          {SORT_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <span className="chip-set" role="group" aria-label="Activity filter">
        {ACTIVITY_FILTERS.map((f) => (
          <Toggle key={f} on={s.activity === f} label={ACTIVITY_LABELS[f]} onClick={() => onChange({ activity: f })} />
        ))}
      </span>
      <span className="chip-set" role="group" aria-label="Source filter">
        {SOURCE_FILTERS.map((f) => (
          <Toggle key={f} on={s.source === f} label={SOURCE_LABELS[f]} onClick={() => onChange({ source: f })} />
        ))}
      </span>
      <span className="chip-set">
        <Toggle on={s.dirtyOnly} label="Uncommitted changes" onClick={() => onChange({ dirtyOnly: !s.dirtyOnly })} />
        <Toggle on={s.showHidden} label={`Hidden (${hiddenCount})`} onClick={() => onChange({ showHidden: !s.showHidden })} />
      </span>
      <label>
        Inactive after
        <input
          key={s.inactiveDays}
          className="days"
          type="number"
          min={1}
          max={MAX_INACTIVE_DAYS}
          defaultValue={s.inactiveDays}
          onBlur={(e) => commitDays(e.currentTarget)}
          onKeyDown={(e) => e.key === 'Enter' && commitDays(e.currentTarget)}
        />
        days
      </label>
      <button
        type="button"
        className="chip toggle"
        data-testid="card-settings-toggle"
        aria-expanded={cardsOpen}
        onClick={() => setCardsOpen(!cardsOpen)}
      >
        {cardsOpen ? '▾' : '▸'} Card view
      </button>
      {cardsOpen && <CardSettings cards={s.cards} onChange={(cards) => onChange({ cards })} />}
    </div>
  )
}
