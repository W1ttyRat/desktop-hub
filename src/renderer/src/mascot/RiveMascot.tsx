import { useEffect, useRef, useState } from 'react'
import { useRive, useStateMachineInput } from '@rive-app/react-canvas'
import { MASCOT_EMOTIONS, MASCOT_STATES } from '@shared/mascot'
import { mascotController, MascotController, useFakeVisemes } from './MascotController'
import { CanvasMascot } from './CanvasMascot'
import { HologramLayer, type HoloColors } from './HologramLayer'
import { usePointerInteractions } from './usePointerInteractions'
import { mascotRivUrl, RIVE_INPUTS as N, RIVE_STATE_MACHINE } from './riveAsset'

interface Props {
  controller?: MascotController
  size?: number
  pet?: boolean
}

function readColors(): HoloColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string, d: string): string => cs.getPropertyValue(n).trim() || d
  return { primary: v('--primary', '#a56bff'), secondary: v('--secondary', '#4dffc3'), glow: v('--glow', '#a56bff88') }
}

/**
 * Rive renderer on the same MascotController inputs as CanvasMascot. Falls back to CanvasMascot when
 * `resources/mascot.riv` is missing or fails to load. HologramLayer (back + front) is drawn on
 * overlay canvases around the Rive canvas so the hologram look stays on top.
 */
export function RiveMascot(props: Props): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  if (!mascotRivUrl || failed) return <CanvasMascot {...props} />
  return <RiveWisp {...props} onFail={() => setFailed(true)} />
}

function RiveWisp({
  controller = mascotController,
  size = 260,
  pet = false,
  onFail
}: Props & { onFail: () => void }): React.JSX.Element {
  const wrap = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const pointer = usePointerInteractions(wrap)
  useFakeVisemes(controller)

  const { rive, RiveComponent } = useRive({
    src: mascotRivUrl!,
    stateMachines: RIVE_STATE_MACHINE,
    autoplay: true,
    onLoadError: onFail
  })
  const state = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.state)
  const emotion = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.emotion)
  const talking = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.isTalking)
  const lookX = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.lookX)
  const lookY = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.lookY)
  const blink = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.blink)
  const poke = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.poke)
  const viseme = useStateMachineInput(rive, RIVE_STATE_MACHINE, N.visemeIndex)

  // Push controller inputs into the state machine; triggers fire when their counter changes.
  useEffect(() => {
    let last = controller.getInputs()
    const set = (i: typeof state, v: number | boolean): void => {
      if (i) i.value = v
    }
    const push = (s: typeof last, first: boolean): void => {
      set(state, MASCOT_STATES.indexOf(s.state))
      set(emotion, MASCOT_EMOTIONS.indexOf(s.emotion))
      set(talking, s.isTalking)
      set(lookX, s.lookX)
      set(lookY, s.lookY)
      set(viseme, s.visemeIndex)
      if (!first && s.blink !== last.blink) blink?.fire()
      if (!first && s.poke !== last.poke) poke?.fire()
      last = s
    }
    push(last, true)
    return controller.subscribe(() => push(controller.getInputs(), false))
  }, [controller, state, emotion, talking, lookX, lookY, blink, poke, viseme])

  // Hologram layers above and below the Rive canvas.
  useEffect(() => {
    const dpr = window.devicePixelRatio || 1
    const ctxs = [back.current, front.current].map((c) => {
      if (!c) return null
      c.width = size * dpr
      c.height = size * dpr
      const x = c.getContext('2d')
      x?.scale(dpr, dpr)
      return x
    })
    const [b, f] = ctxs
    if (!b || !f) return
    const holo = new HologramLayer()
    let colors = readColors()
    let last = performance.now()
    let frame = 0
    let raf = 0
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const t = now / 1000
      const s = controller.getInputs()
      if (frame++ % 60 === 0) colors = readColors()
      b.clearRect(0, 0, size, size)
      f.clearRect(0, 0, size, size)
      holo.update(dt, s.state === 'thinking' ? 1.5 : s.isTalking ? 1 : s.state === 'sleeping' ? -0.4 : 0)
      holo.drawBack(b, size, size, colors, t)
      holo.drawFront(f, size, size, colors, t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [controller, size])

  const layer: React.CSSProperties = { position: 'absolute', inset: 0, width: size, height: size, pointerEvents: 'none' }
  return (
    <div
      ref={wrap}
      className="mascot-canvas"
      style={{ position: 'relative', width: size, height: size }}
      {...(pet ? {} : pointer)}
    >
      <canvas ref={back} style={layer} />
      <RiveComponent style={{ position: 'absolute', inset: 0, width: size, height: size }} />
      <canvas ref={front} style={layer} />
    </div>
  )
}
