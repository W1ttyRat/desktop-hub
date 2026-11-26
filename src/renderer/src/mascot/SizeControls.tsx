/** Phase 58: mascot size per place (sliders), the Small / Medium / Large presets and the roaming area. */
import { useState } from 'react'
import { MASCOT_LIMITS, MASCOT_PLACES, MASCOT_SCALES, presetOf, presetSizes, type MascotPlace } from '@shared/rig'
import { ROAM_AREAS, type RoamArea } from '@shared/roam'
import { useMascotInputs } from './MascotController'
import { roamArea, saveRoamArea } from './roamSettings'
import { applySizes } from './scaleSetting'

/** Each label names where the size applies. */
const PLACE_LABELS: Record<MascotPlace, string> = {
  panel: 'in the app panels',
  roam: 'walking inside the app',
  pet: 'on the desktop (app minimized)'
}
const AREA_LABELS: Record<RoamArea, string> = {
  anywhere: 'anywhere',
  left: 'left half',
  right: 'right half',
  bottom: 'bottom of the window',
  off: 'off'
}

export function SizeControls(): React.JSX.Element {
  const { sizes } = useMascotInputs()
  const preset = presetOf(sizes)
  const [area, setArea] = useState(roamArea.value)
  return (
    <div className="row" data-testid="mascot-sizes">
      <span className="dim">size</span>
      {MASCOT_SCALES.map((s) => (
        <button key={s} className={`btn small${preset === s ? ' primary' : ''}`} data-testid={`mascot-size-${s}`} onClick={() => applySizes(presetSizes(s))}>
          {s}
        </button>
      ))}
      {MASCOT_PLACES.map((place) => (
        <label key={place} className="dim">
          {PLACE_LABELS[place]}{' '}
          <input
            type="range"
            data-testid={`mascot-size-${place}`}
            min={MASCOT_LIMITS[place].min}
            max={MASCOT_LIMITS[place].max}
            value={sizes[place]}
            onChange={(e) => applySizes({ ...sizes, [place]: Number(e.target.value) })}
          />{' '}
          {sizes[place]} px
        </label>
      ))}
      <label className="dim" title="Where the mascot may walk inside this window">
        roaming area{' '}
        <select
          data-testid="roam-area"
          value={area}
          onChange={(e) => {
            const next = e.target.value as RoamArea
            saveRoamArea(next)
            setArea(next)
          }}
        >
          {ROAM_AREAS.map((a) => (
            <option key={a} value={a}>
              {AREA_LABELS[a]}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
