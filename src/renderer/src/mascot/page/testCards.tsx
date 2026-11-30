/** Phase 60: hand-triggered animations (preview or desktop pet), and direct mood and event buttons. */
import { MASCOT_EMOTIONS, MASCOT_STATES } from '@shared/mascot/mascot'
import { TEST_ANIMS, TEST_ANIM_LABELS } from '@shared/mascot/testAnim'
import { Field, Segmented } from '../../ui/controls'
import { mascotDirector } from '../director'
import { mascotController, useMascotInputs } from '../MascotController'
import type { AnimationTest, TestTarget } from '../useAnimationTest'

const TARGETS: { value: TestTarget; label: string; testId: string }[] = [
  { value: 'preview', label: 'preview on this page', testId: 'test-target-preview' },
  { value: 'pet', label: 'desktop pet', testId: 'test-target-pet' }
]

export function TestAnimationsCard({ test }: { test: AnimationTest }): React.JSX.Element {
  return (
    <>
      <Field label="Show on" help="Nothing is saved; the desktop pet is shown while you test it">
        <Segmented label="Show on" options={TARGETS} value={test.target} onChange={test.setTarget} />
      </Field>
      <div className="ui-actions" data-testid="test-animations">
        {TEST_ANIMS.map((anim) => (
          <button key={anim} className={`btn small${test.active === anim ? ' primary' : ''}`} data-testid={`test-anim-${anim}`} onClick={() => test.play(anim)}>
            {TEST_ANIM_LABELS[anim]}
          </button>
        ))}
        <button className="btn small" data-testid="test-anim-stop" disabled={test.active === null} onClick={test.stop}>
          back to normal
        </button>
      </div>
    </>
  )
}

export function TestEventsCard(): React.JSX.Element {
  const m = useMascotInputs()
  const d = mascotController.dispatch
  return (
    <>
      <p className="ui-sub">These change the mascot until it next reacts to something.</p>
      <div className="ui-actions" data-testid="mascot-states">
        {MASCOT_STATES.map((state) => (
          <button key={state} className={`btn small${m.state === state ? ' primary' : ''}`} onClick={() => d({ type: 'setState', state })}>
            {state}
          </button>
        ))}
      </div>
      <div className="ui-actions">
        {MASCOT_EMOTIONS.map((emotion) => (
          <button key={emotion} className={`btn small${m.emotion === emotion ? ' primary' : ''}`} onClick={() => d({ type: 'setEmotion', emotion })}>
            {emotion}
          </button>
        ))}
      </div>
      <div className="ui-actions">
        <button className="btn small" onClick={() => d({ type: 'blink' })}>
          blink
        </button>
        <button className="btn small" onClick={() => d({ type: 'poke' })}>
          poke
        </button>
        <button className="btn small" onClick={() => d({ type: 'setTalking', value: !m.isTalking })}>
          talking: {m.isTalking ? 'on' : 'off'}
        </button>
        <button className="btn small" onClick={() => mascotDirector.onSystem({ type: 'notification' })}>
          test notification
        </button>
      </div>
      <p className="ui-sub">
        state: {m.state}, mood: {m.emotion}, looking at ({m.lookX.toFixed(2)}, {m.lookY.toFixed(2)}), mouth shape {m.visemeIndex}
      </p>
    </>
  )
}
