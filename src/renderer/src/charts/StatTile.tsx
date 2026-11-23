/** One big number with a label and an optional hint line. Focusable so a keyboard user can land on it. */
export function StatTile({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId?: string }): React.JSX.Element {
  return (
    <div className="stat-tile" data-testid={testId} tabIndex={0} role="group" aria-label={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  )
}
