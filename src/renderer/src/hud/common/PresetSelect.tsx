// Permission preset picker; asks for confirmation before Full. Shows "Custom" after changes made by hand.
import { FULL_WARNING, PRESET_IDS, PRESETS, type PresetId } from '@shared/projects/permissionPresets'

interface Props {
  value: PresetId | null
  custom?: boolean
  disabled?: boolean
  onPick(preset: PresetId): void
}

export function PresetSelect({ value, custom = false, disabled, onPick }: Props): React.JSX.Element {
  return (
    <select
      className="select"
      data-testid="preset-select"
      title={custom || !value ? 'Pick a preset to reset the mode' : PRESETS[value].hint}
      value={custom ? 'custom' : (value ?? '')}
      disabled={disabled}
      onChange={(e) => {
        const preset = e.target.value as PresetId
        if (preset === 'full' && !window.confirm(FULL_WARNING)) return
        onPick(preset)
      }}
    >
      {custom && (
        <option value="custom" disabled>
          Custom
        </option>
      )}
      {PRESET_IDS.map((p) => (
        <option key={p} value={p} title={PRESETS[p].hint}>
          {PRESETS[p].label}
        </option>
      ))}
    </select>
  )
}
