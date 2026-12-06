import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './theme/themes.css'
import { applyTheme } from './theme/themes'
import { Mascot } from './mascot/Mascot'
import { MascotController } from './mascot/MascotController'
import { initPacks } from './mascot/packs'
import { isAtHead, isOverMascot } from './mascot/petHit'
import { PatStroke } from '@shared/mascot/bond'
import { initialMascot, type MascotInputs } from '@shared/mascot/mascot'
import type { Facing, Pose } from '@shared/mascot/pose'
import { forcedPoseWins } from '@shared/pet/desktop'
import { ZapFx } from '@shared/mascot/zap'
import { fakeViseme } from '@shared/mascot/fakeViseme'
import { applyTest, type TestAnim } from '@shared/mascot/testAnim'
import { NO_BREAK, type BreakState } from '@shared/pet/breaks'
import { petFps } from './mascot/roamSettings'
import { BreakCard } from './mascot/BreakCard'
import { MicLightDot } from './hud/voice/MicLightDot'
import type { ZapSource } from './mascot/zapPaint'

/** Same pixels as the pet window; its own controller, fed by the HUD over IPC. */
const petController = new MascotController()
/** Pixels the pointer must move after press before it counts as a drag, not a click. */
const DRAG_PX = 5

/** Phase 30: the pet's zap effect. Main drives the beats (it moves the window while the pet is invisible). */
const fx = new ZapFx()
let fxLast = performance.now()
const zapSource: ZapSource & { calm: boolean } = {
  calm: false,
  view() {
    const now = performance.now()
    fx.update(Math.min(0.1, (now - fxLast) / 1000))
    fxLast = now
    return fx.view
  }
}
/** No hit area while the pet flickers: it can only be grabbed where it is actually visible and settled. */
const zapping = (): boolean => fx.view !== null

function Pet(): React.JSX.Element {
  const [breakState, setBreakState] = useState<BreakState>(NO_BREAK)
  useEffect(() => {
    const syncTheme = (): void => void window.hub.theme.get().then(applyTheme)
    syncTheme()
    // Phase 27: the HUD's mood is mirrored as is; body pose is the pet's own (wave on arrival, walk while strolling, sleep).
    let lastIn: MascotInputs = initialMascot
    let walking = false
    let facing: Facing = 1
    let waveUntil = 0
    let roam = true
    let waveTimer = 0
    // Phase 34: main forces a body pose (perch, dangle, tossed, land, laydown, dance, arrive, leave); null = the pet's own.
    let forced: { pose: Pose | null; facing: Facing | null } = { pose: null, facing: null }
    // Phase 60: a test animation from the Mascot page beats every other pose.
    let test: TestAnim | null = null
    // The HUD makes the mouth shapes; hidden, its timers are throttled, so a stale shape is replaced here while talking.
    let visemeAt = performance.now()
    let fake: number | null = null
    const show = (i: MascotInputs): void => petController.set(fake !== null && i.isTalking ? { ...i, visemeIndex: fake } : i)
    const render = (): void => {
      if (test) {
        show(applyTest({ ...lastIn, facing: 1 }, test))
        return
      }
      if (forced.pose && forcedPoseWins(forced.pose, walking)) {
        show({ ...lastIn, pose: forced.pose, facing: forced.facing ?? facing })
        return
      }
      const pose: Pose = walking ? 'walk' : performance.now() < waveUntil ? 'wave' : lastIn.state === 'sleeping' ? 'sleep' : 'stand'
      show({ ...lastIn, pose, facing })
    }
    const visemeTimer = window.setInterval(() => {
      const next = fakeViseme(lastIn.isTalking, visemeAt, performance.now(), Math.random)
      if (next === null && fake === null) return
      fake = next
      render()
    }, 110)
    const offInputs = window.hub.pet.onInputs((i) => {
      if (i.visemeIndex !== lastIn.visemeIndex || i.isTalking !== lastIn.isTalking) {
        visemeAt = performance.now()
        fake = null
      }
      lastIn = i
      render()
    })
    const offPose = window.hub.pet.onPose((p) => {
      forced = p
      render()
    })
    const offTest = window.hub.pet.onTest((anim) => {
      test = anim
      render()
    })
    // Phase 62: no strolls while the break card is up, so its buttons hold still.
    let breakShown = false
    const offBreak = window.hub.pet.onBreakState((s) => {
      breakShown = s.phase !== 'none'
      setBreakState(s)
    })
    const offRoam = window.hub.pet.onRoam((on) => (roam = on))
    const offWalking = window.hub.pet.onWalking((w) => {
      walking = w.moving
      if (w.moving) facing = w.dir
      render()
    })
    const offZap = window.hub.pet.onZap((z) => {
      zapSource.calm = z.calm
      fxLast = performance.now()
      if (z.phase === 'end') fx.clear()
      else {
        fx.play(z.phase, z.ms / 1000)
        interactive = false
        window.hub.pet.setInteractive(false)
      }
    })
    let strollTimer = 0
    const scheduleStroll = (): void => {
      strollTimer = window.setTimeout(
        () => {
          const calm = lastIn.state === 'idle' || lastIn.state === 'happy'
          if (roam && calm && !breakShown && !walking && !press && !interactive && document.visibilityState === 'visible') window.hub.pet.walk()
          scheduleStroll()
        },
        7000 + Math.random() * 9000
      )
    }
    scheduleStroll()
    let interactive = false
    // Phase 72: a press that starts on the head strokes it; it only becomes a drag once the pointer leaves the head.
    let press: { x: number; y: number; dragging: boolean; head: PatStroke | null; patted: boolean } | null = null
    // Main resets the window to click-through on every show; forget any stale hover/press state too.
    const offShown = window.hub.pet.onShown(() => {
      interactive = false
      press = null
      walking = false
      waveUntil = performance.now() + 1800 // arrives with a wave, like it just walked out of the HUD
      window.clearTimeout(waveTimer)
      waveTimer = window.setTimeout(render, 1900)
      render()
      syncTheme()
    })
    const setInteractive = (on: boolean): void => {
      if (on === interactive) return
      interactive = on
      window.hub.pet.setInteractive(on)
    }
    /** The window is a square that follows the pet size, so the live window width is its edge. */
    const over = (e: MouseEvent): boolean =>
      !zapping() && isOverMascot(e.clientX, e.clientY, window.innerWidth, lastIn.sizes.pet, petController.getInputs().facing)
    const atHead = (e: MouseEvent): boolean => isAtHead(e.clientY, window.innerWidth, lastIn.sizes.pet)
    const overCard = (e: MouseEvent): boolean => e.target instanceof Element && e.target.closest('.break-card') !== null
    const onMove = (e: MouseEvent): void => {
      if (press) {
        if (press.head && over(e) && atHead(e)) {
          if (press.head.move(e.screenX, performance.now())) {
            press.patted = true
            window.hub.pet.pat()
          }
          return
        }
        press.head = null
        if (!press.dragging && Math.hypot(e.screenX - press.x, e.screenY - press.y) > DRAG_PX) {
          press.dragging = true
          window.hub.pet.dragStart()
        }
        if (press.dragging) window.hub.pet.dragMove()
        return
      }
      setInteractive((!zapping() && overCard(e)) || over(e))
    }
    const onDown = (e: MouseEvent): void => {
      if (e.button !== 0 || overCard(e) || !over(e)) return
      press = { x: e.screenX, y: e.screenY, dragging: false, head: atHead(e) ? new PatStroke() : null, patted: false }
    }
    const onUp = (e: MouseEvent): void => {
      const p = press
      press = null
      if (!p) return
      if (p.dragging) window.hub.pet.dragEnd()
      else if (!p.patted) window.hub.pet.click() // a pat must not bring the hub back
      setInteractive(over(e))
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.clearInterval(visemeTimer)
      offInputs()
      offRoam()
      offPose()
      offTest()
      offBreak()
      offWalking()
      offZap()
      window.clearTimeout(strollTimer)
      window.clearTimeout(waveTimer)
      offShown()
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup', onUp)
    }
  }, [])

  return (
    <>
      <Mascot controller={petController} place="pet" pet fps={petFps()} zap={zapSource} />
      <MicLightDot />
      <BreakCard state={breakState} onAction={(a) => window.hub.pet.breakAction(a)} />
    </>
  )
}

initPacks()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Pet />
  </StrictMode>
)
