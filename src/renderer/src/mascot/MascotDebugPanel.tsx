import { MASCOT_EMOTIONS, MASCOT_STATES } from '@shared/mascot'
import { mascotController, useMascotInputs } from './MascotController'
import { CanvasMascot } from './CanvasMascot'

/** Mascot preview plus a button for every state, emotion and trigger. */
export function MascotDebugPanel(): React.JSX.Element {
  const m = useMascotInputs()
  const d = mascotController.dispatch
  return (
    <section className="panel mascot-panel">
      <h1 className="panel-title">Mascot</h1>
      <div className="mascot-row">
        <CanvasMascot />
        <div className="mascot-controls">
          <div className="row" data-testid="mascot-states">
            {MASCOT_STATES.map((state) => (
              <button
                key={state}
                className={`btn${m.state === state ? ' primary' : ''}`}
                onClick={() => d({ type: 'setState', state })}
              >
                {state}
              </button>
            ))}
          </div>
          <div className="row">
            {MASCOT_EMOTIONS.map((emotion) => (
              <button
                key={emotion}
                className={`btn${m.emotion === emotion ? ' primary' : ''}`}
                onClick={() => d({ type: 'setEmotion', emotion })}
              >
                {emotion}
              </button>
            ))}
          </div>
          <div className="row">
            <button className="btn" onClick={() => d({ type: 'blink' })}>
              blink
            </button>
            <button className="btn" onClick={() => d({ type: 'poke' })}>
              poke
            </button>
            <button className="btn" onClick={() => d({ type: 'setTalking', value: !m.isTalking })}>
              isTalking: {String(m.isTalking)}
            </button>
          </div>
          <p className="dim">
            state={m.state} emotion={m.emotion} look=({m.lookX.toFixed(2)}, {m.lookY.toFixed(2)}) viseme={m.visemeIndex}
          </p>
        </div>
      </div>
    </section>
  )
}
