/** Phase 67: shared settings components (section card, field row, switch, segmented choice, slider, select, number). */
import { useId, useState, type ReactNode } from 'react'
import './ui.css'

export function SectionCard({ title, sub, className = '', children }: { title?: string; sub?: string; className?: string; children: ReactNode }): React.JSX.Element {
  return (
    <section className={`ui-card ${className}`}>
      {title && <h2>{title}</h2>}
      {sub && <p className="ui-sub">{sub}</p>}
      {children}
    </section>
  )
}

/** One setting: name and optional help on the left, the control on the right (wraps below when narrow). */
export function Field({ label, help, htmlFor, children }: { label: ReactNode; help?: string; htmlFor?: string; children: ReactNode }): React.JSX.Element {
  return (
    <div className="ui-field">
      <label className="ui-name" htmlFor={htmlFor}>
        {label}
        {help && <small>{help}</small>}
      </label>
      {children}
    </div>
  )
}

interface ToggleProps {
  label: ReactNode
  help?: string
  checked: boolean
  disabled?: boolean
  testId?: string
  onChange(v: boolean): void
}

export function Toggle({ label, help, checked, disabled, testId, onChange }: ToggleProps): React.JSX.Element {
  const id = useId()
  return (
    <Field label={label} help={help} htmlFor={id}>
      <input id={id} type="checkbox" className="ui-switch" data-testid={testId} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </Field>
  )
}

export interface Option<T> {
  value: T
  label: string
  testId?: string
}

/** A row of exclusive buttons, for short option lists. `value` null = none selected. */
export function Segmented<T extends string>({ label, options, value, testId, onChange }: { label: string; options: readonly Option<T>[]; value: T | null; testId?: string; onChange(v: T): void }): React.JSX.Element {
  return (
    <div className="ui-seg" role="group" aria-label={label} data-testid={testId}>
      {options.map((o) => (
        <button key={o.value} type="button" data-testid={o.testId} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

interface SelectProps {
  label: ReactNode
  help?: string
  value: string
  options: readonly Option<string>[]
  testId?: string
  onChange(v: string): void
}

export function SelectField({ label, help, value, options, testId, onChange }: SelectProps): React.JSX.Element {
  const id = useId()
  return (
    <Field label={label} help={help} htmlFor={id}>
      <select id={id} className="ui-input" data-testid={testId} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit: string
  testId?: string
  onChange(v: number): void
}

export function SliderField({ label, value, min, max, step, unit, testId, onChange }: SliderProps): React.JSX.Element {
  const id = useId()
  return (
    <Field label={label} htmlFor={id}>
      <span className="ui-slider">
        <input id={id} type="range" data-testid={testId} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        <output>
          {value}
          {unit}
        </output>
      </span>
    </Field>
  )
}

interface MinutesProps {
  label: string
  value: number
  range: { min: number; max: number }
  disabled?: boolean
  testId?: string
  onSave(v: number): void
}

/** Saves only whole in-range values, so the field can be cleared while typing. */
export function MinutesField({ label, value, range, disabled, testId, onSave }: MinutesProps): React.JSX.Element {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Field label={label} htmlFor={id}>
      <span>
        <input
          id={id}
          type="number"
          className="ui-input ui-number"
          data-testid={testId}
          min={range.min}
          max={range.max}
          value={draft ?? value}
          disabled={disabled}
          onChange={(e) => {
            setDraft(e.target.value)
            const v = Number(e.target.value)
            if (Number.isInteger(v) && v >= range.min && v <= range.max) onSave(v)
          }}
          onBlur={() => setDraft(null)}
        />{' '}
        min
      </span>
    </Field>
  )
}
