/** Phase 58: desktop pet options (opacity, lock, monitor, stroll, always on top). Perch is a companion setting. */
import { useEffect, useState } from 'react'
import { OPACITY, type PetDisplay, type PetOptions } from '@shared/petOptions'
import { petOptions, savePetOptions } from './roamSettings'

export function PetControls(): React.JSX.Element {
  const [opts, setOpts] = useState<PetOptions>(() => ({ ...petOptions }))
  const [displays, setDisplays] = useState<PetDisplay[]>([])
  useEffect(() => void window.hub.pet.displays().then(setDisplays), [])
  const set = (patch: Partial<PetOptions>): void => {
    savePetOptions(patch)
    setOpts({ ...petOptions })
  }
  const check = (key: 'locked' | 'stroll' | 'onTop', label: string, title: string): React.JSX.Element => (
    <label className="dim" title={title}>
      <input type="checkbox" data-testid={`pet-${key}`} checked={opts[key]} onChange={(e) => set({ [key]: e.target.checked })} /> {label}
    </label>
  )
  const missing = opts.monitor !== null && !displays.some((d) => d.id === opts.monitor)
  return (
    <div className="row" data-testid="pet-options">
      <label className="dim">
        pet opacity{' '}
        <input
          type="range"
          data-testid="pet-opacity"
          min={OPACITY.min}
          max={OPACITY.max}
          step={OPACITY.step}
          value={opts.opacity}
          onChange={(e) => set({ opacity: Number(e.target.value) })}
        />{' '}
        {opts.opacity}%
      </label>
      {check('locked', 'lock pet position', 'No dragging, strolling or perching; a click still brings the hub back')}
      {check('stroll', 'pet strolls', 'Short walks along the desktop; also needs "Walks around the app"')}
      {check('onTop', 'pet always on top', 'Off: other windows can cover it, and it does not perch on them')}
      <label className="dim" title="Where it appears, strolls and perches; you can still drag it elsewhere">
        pet monitor{' '}
        <select data-testid="pet-monitor" value={opts.monitor ?? ''} onChange={(e) => set({ monitor: e.target.value ? Number(e.target.value) : null })}>
          <option value="">any</option>
          {displays.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
          {missing && <option value={opts.monitor ?? ''}>not connected</option>}
        </select>
      </label>
    </div>
  )
}
