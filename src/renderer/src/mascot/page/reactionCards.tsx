/** Phase 67: what the mascot reacts to, split into "Claude and events" and "You". */
import { useState } from 'react'
import type { MascotToggles } from '@shared/mascot/mascot'
import { REACTION_LEVELS, type ReactionLevel } from '@shared/mascot/reactions'
import { Field, Segmented, Toggle } from '../../ui/controls'
import { mascotDirector } from '../director'
import { loadLevel, saveLevel, saveToggle } from '../useMascotHost'

export type ToggleRow = [keyof MascotToggles, string, string]

/** Switches for the given reactions, each with a short explanation. */
export function useToggles(): [MascotToggles, (rows: ToggleRow[]) => React.JSX.Element[]] {
  const [toggles, setToggles] = useState(() => ({ ...mascotDirector.toggles }))
  const render = (rows: ToggleRow[]): React.JSX.Element[] =>
    rows.map(([key, label, help]) => (
      <Toggle
        key={key}
        label={label}
        help={help}
        testId={`toggle-${key}`}
        checked={toggles[key]}
        onChange={(v) => {
          saveToggle(key, v)
          setToggles({ ...mascotDirector.toggles })
        }}
      />
    ))
  return [toggles, render]
}

export function ClaudeReactions(): React.JSX.Element {
  const [, rows] = useToggles()
  const [level, setLevel] = useState<ReactionLevel>(loadLevel)
  return (
    <div data-testid="mascot-toggles">
      {rows([
        ['activity', 'Reacts to Claude', 'Thinking, answering, asking permission, done, errors'],
        ['system', 'Reacts to events', 'Time of day, notifications, going offline'],
        ['idle', 'Idle behaviour', 'Blinks, looks around, gets bored, dozes off']
      ])}
      <Field label="Reaction strength">
        <Segmented
          label="Reaction strength"
          testId="reaction-level"
          options={REACTION_LEVELS.map((l) => ({ value: l, label: l }))}
          value={level}
          onChange={(l) => {
            saveLevel(l)
            setLevel(l)
          }}
        />
      </Field>
    </div>
  )
}

export function YouReactions(): React.JSX.Element {
  const [toggles, rows] = useToggles()
  return (
    <>
      {rows([
        ['interactions', 'Reacts to you', 'Eyes follow the cursor; poke, drag and petting'],
        ['petHover', 'Desktop pet notices the cursor', 'When the cursor comes close'],
        ['petClick', 'Desktop pet reacts to clicks', 'When you click it'],
        ['petWake', 'Greets you when you return', 'After you have been away for a long while'],
        ['praise', 'Praise', 'The praise button and the command palette entry']
      ])}
      <div className="ui-actions">
        <button className="btn primary" data-testid="praise-btn" disabled={!toggles.praise} onClick={() => mascotDirector.praise()}>
          Praise the mascot
        </button>
      </div>
    </>
  )
}
