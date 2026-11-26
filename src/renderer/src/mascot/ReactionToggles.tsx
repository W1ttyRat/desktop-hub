/** The on / off switches for what the mascot reacts to, each with a short explanation. */
import type { MascotToggles } from '@shared/mascot'
import { saveToggle } from './useMascotHost'

const TOGGLES: [keyof MascotToggles, string, string][] = [
  ['activity', 'Reacts to Claude', 'thinking, answering, asking permission, done, errors'],
  ['interactions', 'Reacts to you', 'eyes follow the cursor; poke, drag and petting'],
  ['idle', 'Idle behaviour', 'blinks, looks around, gets bored, dozes off'],
  ['system', 'Reacts to events', 'time of day, notifications, going offline'],
  ['petHover', 'Desktop pet notices the cursor', 'when the cursor comes close'],
  ['petClick', 'Desktop pet reacts to clicks', 'when you click it'],
  ['petWake', 'Greets you when you return', 'after you have been away for a long while'],
  ['praise', 'Praise', 'the praise button and the command palette entry'],
  ['roam', 'Walks around the app', 'moves about, notices what you do and may ask questions']
]

export function ReactionToggles({ toggles, onChange }: { toggles: MascotToggles; onChange(): void }): React.JSX.Element {
  return (
    <div className="mascot-group" data-testid="mascot-toggles">
      {TOGGLES.map(([key, label, help]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={toggles[key]}
            onChange={(e) => {
              saveToggle(key, e.target.checked)
              onChange()
            }}
          />{' '}
          {label} <span className="dim">({help})</span>
        </label>
      ))}
    </div>
  )
}
