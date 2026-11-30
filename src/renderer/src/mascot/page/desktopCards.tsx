/** Phase 67: the desktop pet window (phase 58) and what the mascot does on the desktop. */
import { useEffect, useState } from 'react'
import { NAP_MINUTES_RANGE } from '@shared/pet/desktop'
import { OPACITY, type PetDisplay, type PetOptions } from '@shared/mascot/petOptions'
import { MinutesField, SelectField, SliderField, Toggle } from '../../ui/controls'
import { companionSettings, moveSettings, petOptions, saveCompanion, savePetOptions } from '../roamSettings'

export function PetWindowCard(): React.JSX.Element {
  const [opts, setOpts] = useState<PetOptions>(() => ({ ...petOptions }))
  const [displays, setDisplays] = useState<PetDisplay[]>([])
  useEffect(() => void window.hub.pet.displays().then(setDisplays), [])
  const set = (patch: Partial<PetOptions>): void => {
    savePetOptions(patch)
    setOpts({ ...petOptions })
  }
  const check = (key: 'locked' | 'stroll' | 'onTop', label: string, help: string): React.JSX.Element => (
    <Toggle label={label} help={help} testId={`pet-${key}`} checked={opts[key]} onChange={(v) => set({ [key]: v })} />
  )
  const missing = opts.monitor !== null && !displays.some((d) => d.id === opts.monitor)
  return (
    <div data-testid="pet-options">
      <SliderField label="Pet opacity" testId="pet-opacity" min={OPACITY.min} max={OPACITY.max} step={OPACITY.step} unit="%" value={opts.opacity} onChange={(opacity) => set({ opacity })} />
      {check('locked', 'Lock pet position', 'No dragging, strolling or perching; a click still brings the hub back')}
      {check('stroll', 'Pet strolls', 'Short walks along the desktop; also needs "Walks around the app"')}
      {check('onTop', 'Pet always on top', 'Off: other windows can cover it, and it does not perch on them')}
      <SelectField
        label="Pet monitor"
        help="Where it appears, strolls and perches; you can still drag it elsewhere"
        testId="pet-monitor"
        value={String(opts.monitor ?? '')}
        options={[
          { value: '', label: 'any' },
          ...displays.map((d) => ({ value: String(d.id), label: d.label })),
          ...(missing ? [{ value: String(opts.monitor), label: 'not connected' }] : [])
        ]}
        onChange={(v) => set({ monitor: v ? Number(v) : null })}
      />
    </div>
  )
}

const MEDIA_HELP = "Reads only whether something plays, its media type and the playing app's id (browsers count as video); never titles. Off in calm mode"

export function CompanionCard(): React.JSX.Element {
  const [comp, setComp] = useState(() => ({ ...companionSettings }))
  const set = (patch: Partial<typeof companionSettings>): void => {
    saveCompanion(patch)
    setComp({ ...companionSettings })
  }
  const calm = moveSettings.calm
  return (
    <>
      <Toggle label="Perch on windows" help="She sits on the top edge of your other windows (only window positions are read; titles never are)" testId="companion-perch" checked={comp.perch} onChange={(perch) => set({ perch })} />
      <Toggle label="Nap when I'm away" help="After a while without keyboard or mouse input (or at night, in your quiet hours) she lies down and sleeps" testId="companion-nap" checked={comp.nap} onChange={(nap) => set({ nap })} />
      <MinutesField label="Nap after" testId="companion-nap-minutes" range={NAP_MINUTES_RANGE} value={comp.napMinutes} disabled={!comp.nap} onSave={(napMinutes) => set({ napMinutes })} />
      <Toggle label="Watch videos" help={MEDIA_HELP} testId="companion-watch" checked={comp.watch} disabled={calm} onChange={(watch) => set({ watch })} />
      <Toggle label="Dance when music plays" help={MEDIA_HELP} testId="companion-dance" checked={comp.dance} disabled={calm} onChange={(dance) => set({ dance })} />
      <Toggle label="Stay during full-screen video" help="When off, the desktop pet hides while anything is full screen" testId="companion-fullscreen" checked={comp.fullscreenStay} onChange={(fullscreenStay) => set({ fullscreenStay })} />
      <Toggle label="Mischief mode" help="Now and then the desktop pet pulls your cursor for a moment, hides behind a window or nudges one. Never while you type or something is full screen. Off in calm mode" testId="companion-mischief" checked={comp.mischief} disabled={calm} onChange={(mischief) => set({ mischief })} />
    </>
  )
}
