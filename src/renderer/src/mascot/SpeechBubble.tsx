import { useSyncExternalStore } from 'react'
import { personaSpeaker } from './useMascotHost'

/**
 * The mascot's speech bubble. It is only mounted next to the mascot (the Home panel), in normal flow,
 * so it can never overlap a chat transcript. `aria-live` so screen readers get the line.
 */
export function SpeechBubble(): React.JSX.Element {
  const line = useSyncExternalStore(personaSpeaker.subscribe, personaSpeaker.getLine)
  return (
    <div className="speech-slot" aria-live="polite">
      {line && (
        <div className={`speech-bubble${line.source === 'fresh' ? ' fresh' : ''}`} data-testid="speech-bubble">
          {line.text}
        </div>
      )}
    </div>
  )
}
