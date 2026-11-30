/** Phase 67: speech bubbles and break reminders (phase 62), with snooze and a button that runs the whole flow. */
import { useState, useSyncExternalStore } from 'react'
import { CHATTINESS, type Chattiness } from '@shared/mascot/ask'
import { BREAK_MINUTES_RANGE, WORK_MINUTES_RANGE, type BreakSettings } from '@shared/pet/breaks'
import { Feat } from '../../hud/common/Feat'
import { Field, MinutesField, Segmented, Toggle } from '../../ui/controls'
import { mascotDirector } from '../director'
import { askGate, saveChattiness } from '../roamSettings'
import { loadBreakSettings, loadPersonaSettings, personaSpeaker, saveBreakSettings, savePersonaSettings } from '../useMascotHost'

export function SpeechCard(): React.JSX.Element {
  const [persona, setPersona] = useState(() => ({ ...personaSpeaker.settings, ...loadPersonaSettings() }))
  const [chat, setChat] = useState<Chattiness>(askGate.level)
  const set = (patch: Partial<typeof persona>): void => {
    const next = { ...persona, ...patch }
    savePersonaSettings(next)
    setPersona(next)
  }
  return (
    <div data-testid="persona-settings">
      <Toggle label="Speech bubbles" testId="persona-enabled" checked={persona.enabled} onChange={(enabled) => set({ enabled })} />
      <Toggle
        label={<Feat id="persona-fresh">Fresh lines from Claude</Feat>}
        help="Asks Claude (Haiku) for a new line now and then; falls back to built-in lines"
        testId="persona-fresh"
        checked={persona.fresh}
        disabled={!persona.enabled}
        onChange={(fresh) => set({ fresh })}
      />
      <Field label="How often it asks you things">
        <Segmented
          label="How often it asks you things"
          testId="chattiness"
          options={CHATTINESS.map((c) => ({ value: c, label: c }))}
          value={chat}
          onChange={(c) => {
            saveChattiness(c)
            setChat(c)
          }}
        />
      </Field>
    </div>
  )
}

export function BreakCardSettings(): React.JSX.Element {
  const [s, setS] = useState<BreakSettings>(loadBreakSettings)
  const [snoozed, setSnoozed] = useState(() => mascotDirector.breaks.snoozed)
  const state = useSyncExternalStore(mascotDirector.breaks.subscribe, mascotDirector.breaks.getState)
  const save = (patch: Partial<BreakSettings>): void => {
    const next = { ...s, ...patch }
    saveBreakSettings(next)
    setS(next)
  }
  return (
    <div data-testid="break-settings">
      <Toggle label="Break reminders" testId="break-enabled" checked={s.enabled} onChange={(enabled) => save({ enabled })} />
      <MinutesField label="After working" testId="break-work-minutes" range={WORK_MINUTES_RANGE} value={s.workMinutes} disabled={!s.enabled} onSave={(workMinutes) => save({ workMinutes })} />
      <MinutesField label="Break length" testId="break-length-minutes" range={BREAK_MINUTES_RANGE} value={s.breakMinutes} onSave={(breakMinutes) => save({ breakMinutes })} />
      <div className="ui-actions">
        <button
          className="btn"
          onClick={() => {
            mascotDirector.breaks.snooze()
            setSnoozed(true)
          }}
        >
          {snoozed ? 'Snoozed (30 min)' : 'Snooze 30 min'}
        </button>
        <button className="btn" data-testid="break-now" disabled={state.phase === 'running'} onClick={() => mascotDirector.breaks.trigger()}>
          Remind me now
        </button>
      </div>
    </div>
  )
}
