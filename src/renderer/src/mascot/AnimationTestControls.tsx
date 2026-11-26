/** Phase 60: the "Test animations" buttons and the choice of where they play. */
import { TEST_ANIMS, TEST_ANIM_LABELS } from '@shared/testAnim'
import type { AnimationTest, TestTarget } from './useAnimationTest'

const TARGETS: [TestTarget, string][] = [
  ['preview', 'preview on this page'],
  ['pet', 'desktop pet']
]

export function AnimationTestControls({ test }: { test: AnimationTest }): React.JSX.Element {
  return (
    <>
      <p className="dim">Play any animation by hand. Nothing is saved; the desktop pet is shown while you test it.</p>
      <div className="row">
        <span className="dim">show on</span>
        {TARGETS.map(([target, label]) => (
          <label key={target} className="dim">
            <input type="radio" name="test-target" data-testid={`test-target-${target}`} checked={test.target === target} onChange={() => test.setTarget(target)} />{' '}
            {label}
          </label>
        ))}
      </div>
      <div className="row" data-testid="test-animations">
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
