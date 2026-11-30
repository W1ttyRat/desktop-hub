/** Phase 60: runs a hand-triggered animation on the panel preview or the desktop pet. Nothing is saved. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { applyTest, leadIn, type TestAnim } from '@shared/mascot/testAnim'
import { MascotController, mascotController } from './MascotController'

export type TestTarget = 'preview' | 'pet'

export interface AnimationTest {
  target: TestTarget
  setTarget(t: TestTarget): void
  active: TestAnim | null
  play(anim: TestAnim): void
  /** Back to normal. */
  stop(): void
  /** The controller the preview draws while it is the target of a test; undefined = the normal mascot. */
  preview: MascotController | undefined
}

export function useAnimationTest(): AnimationTest {
  const [target, setTargetState] = useState<TestTarget>('preview')
  const [active, setActive] = useState<TestAnim | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [preview] = useState(() => new MascotController())
  const shown = useRef<TestAnim | null>(null)
  const timer = useRef(0)

  const stop = useCallback((): void => {
    window.clearTimeout(timer.current)
    shown.current = null
    window.hub.pet.test(null)
    setPreviewing(false)
    setActive(null)
  }, [])

  const play = (anim: TestAnim): void => {
    window.clearTimeout(timer.current)
    const show = (a: TestAnim): void => {
      shown.current = a
      if (target === 'pet') window.hub.pet.test(a)
      else preview.set(applyTest(mascotController.getInputs(), a))
    }
    const first = leadIn(anim)
    show(first.anim)
    if (target === 'preview') setPreviewing(true)
    timer.current = window.setTimeout(() => show(anim), first.ms)
    setActive(anim)
  }

  const setTarget = (t: TestTarget): void => {
    stop()
    setTargetState(t)
  }

  // The preview keeps following gaze, blinks and size while the test holds its pose.
  useEffect(
    () =>
      mascotController.subscribe(() => {
        if (shown.current) preview.set(applyTest(mascotController.getInputs(), shown.current))
      }),
    [preview]
  )

  // Leaving the page or minimizing the app ends the test (main also ends it when the pet takes over).
  useEffect(() => {
    const hidden = (): void => {
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      stop()
    }
  }, [stop])

  return { target, setTarget, active, play, stop, preview: previewing ? preview : undefined }
}
