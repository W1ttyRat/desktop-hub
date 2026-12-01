import { FrameLimiter } from '@shared/mascot/frameLimiter'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ASK_TIMEOUT, REMARK_CHANCE, reactTo, type AskAction, type AskQuestion } from '@shared/mascot/ask'
import type { Pose } from '@shared/mascot/pose'
import { MASCOT_ASPECT, GROUND } from '@shared/mascot/rig'
import { Roamer, limitPerches, perchesFrom, type Perch, type Surface } from '@shared/pet/roam'
import { mascotController } from './MascotController'
import { mascotDirector } from './director'
import { PatStroke } from '@shared/mascot/bond'
import { isAtHead } from './petHit'
import { SpriteMascot } from './SpriteMascot'
import { personaSpeaker } from './useMascotHost'
import { askGate, moveSettings, petFps, roamArea, syncMoveToPet } from './roamSettings'
import { ZapFx, timingFor, type ZapView } from '@shared/mascot/zap'
import type { ZapSource } from './zapPaint'
import { onRoamGoTo, onWatch } from './watchBus'

const MEASURE_MS = 400
/** Gaze is only used while the pointer moved recently. */
const CURSOR_FRESH_MS = 8000
/** Page changes make it walk over at most this often. */
const PAGE_GAP_MS = 4000

function measure(half: number, figH: number): { perches: Perch[]; vp: { w: number; h: number } } {
  const vp = { w: window.innerWidth, h: window.innerHeight }
  const surfaces: Surface[] = []
  const add = (id: string, kind: Surface['kind'], el: Element): void => {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) surfaces.push({ id, kind, rect: { x: r.x, y: r.y, w: r.width, h: r.height } })
  }
  const title = document.querySelector('.titlebar')
  if (title) add('titlebar', 'bar', title)
  const tabs = document.querySelector('.tabs')
  if (tabs) add('tabs', 'bar', tabs)
  document.querySelectorAll('[data-panel]').forEach((el) => add(el.getAttribute('data-panel') ?? 'panel', 'panel', el))
  document.querySelectorAll('.hud-body > section.panel').forEach((el, i) => add(`panel-${i}`, 'panel', el))
  return { perches: limitPerches(perchesFrom(surfaces, vp, half, figH), vp, roamArea.value), vp }
}

/**
 * Phase 27: the mascot as a character that lives on top of the HUD. The layer is click-through; only the character
 * (while it stands still) and an open question take the pointer. Position is written straight to the DOM at a capped
 * frame rate; React renders only for bubbles and questions. Everything stays in memory.
 */
export function RoamLayer({ onAction }: { onAction: (a: AskAction) => void }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [ask, setAsk] = useState<AskQuestion | null>(null)
  const [side, setSide] = useState<'l' | 'r'>('r')
  const [settled, setSettled] = useState(true)
  const charH = useSyncExternalStore(mascotController.subscribe, () => mascotController.getInputs().sizes.roam)
  const charW = Math.round(charH / MASCOT_ASPECT)
  // The layout effect below runs once; it reads the current size from here.
  const dims = useRef({ w: charW, h: charH })
  dims.current = { w: charW, h: charH }
  const line = useSyncExternalStore(personaSpeaker.subscribe, personaSpeaker.getLine)
  const ghost = useRef<HTMLDivElement>(null)
  // Phase 30: where the canvas reads the zap beat from: the roamer's running zap, else a one-shot (coming back from the pet).
  const zapState = useMemo(() => {
    const fx = new ZapFx()
    const st = { fx, runner: null as { view: ZapView | null } | null }
    const source: ZapSource = {
      get calm() {
        return moveSettings.calm
      },
      view: () => st.runner?.view ?? fx.view
    }
    return { st, source }
  }, [])
  const askTimer = useRef<number | null>(null)
  // Phase 72: strokes on the head of the roaming mascot; a press that patted is not also a poke.
  const stroke = useRef<{ head: PatStroke | null; patted: boolean }>({ head: null, patted: false })
  const closeAsk = useRef<(accepted: boolean) => void>(() => undefined)

  closeAsk.current = (accepted: boolean): void => {
    if (askTimer.current) window.clearTimeout(askTimer.current)
    askTimer.current = null
    setAsk((q) => {
      if (q) askGate.closed(accepted)
      return null
    })
  }

  useEffect(() => {
    const roamer = new Roamer({ x: 0, y: 0 })
    let { perches, vp } = measure(dims.current.w * 0.5 + 6, dims.current.h)
    roamer.placeAt(Math.max(40, vp.w - 140), vp.h - 6, 'floor')
    let cursor: { x: number; y: number; at: number } | null = null
    let lastPage = -Infinity
    let wasOn = true
    let lastSettled = true
    let lastSide: 'l' | 'r' = 'r'
    let last = performance.now()
    const limiter = new FrameLimiter(petFps())
    let raf = 0
    const { fx } = zapState.st
    syncMoveToPet()

    // The HUD comes back from the pet (minimize / restore): it materializes where it stands instead of just appearing.
    const onVisible = (): void => {
      if (document.hidden || moveSettings.style !== 'zap') return
      fx.play('in', timingFor(moveSettings.calm).in)
      last = performance.now()
    }
    document.addEventListener('visibilitychange', onVisible)

    roamer.onBegin = (): void => {
      if (askGate.level === 'quiet' || Math.random() >= REMARK_CHANCE[askGate.level]) return
      mascotDirector.remark('remark')
    }

    const remeasure = (): void => {
      if (document.hidden) return
      const m = measure(dims.current.w * 0.5 + 6, dims.current.h)
      perches = m.perches
      vp = m.vp
    }
    const onPointer = (e: PointerEvent): void => {
      cursor = { x: e.clientX, y: e.clientY, at: performance.now() }
    }
    const goto = (targets: string[] | undefined, pose: Pose, hold: number): boolean => {
      for (const id of targets ?? []) if (roamer.goTo(perches, id, pose, hold)) return true
      return false
    }

    const offWatch = onWatch((ev) => {
      if (!mascotDirector.toggles.roam || roamArea.value === 'off') return
      const r = reactTo(ev)
      if (!r) return
      const now = performance.now()
      if (ev.type === 'page') {
        if (now - lastPage < PAGE_GAP_MS) return
        lastPage = now
      }
      // A new page needs a moment to lay out before its panels can be measured.
      window.setTimeout(
        () => {
          remeasure()
          if (!goto(r.targets, r.pose ?? 'think', 3.5) && r.pose) roamer.react(r.pose, 1.5)
        },
        ev.type === 'page' ? 350 : 0
      )
      if (askGate.level === 'quiet') return
      if (r.line) mascotDirector.remark(r.line)
      if (r.ask && askGate.allow(r.ask.key)) {
        setAsk(r.ask)
        if (askTimer.current) window.clearTimeout(askTimer.current)
        askTimer.current = window.setTimeout(() => closeAsk.current(false), ASK_TIMEOUT)
      }
    })
    const offGoto = onRoamGoTo((panel) => {
      window.setTimeout(() => {
        remeasure()
        roamer.goTo(perches, panel, 'wave', 4)
      }, 600)
    })
    const offSession = window.hub.sessions.onEvent((e) => {
      if (e.kind !== 'result' || !mascotDirector.toggles.roam) return
      const r = reactTo({ type: 'session', phase: e.isError ? 'error' : 'done' })
      if (r?.pose) roamer.react(r.pose, 1.6)
    })

    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop)
      if (document.hidden) {
        limiter.reset()
        return
      }
      limiter.setFps(petFps())
      if (!limiter.shouldRun(now)) return
      const dt = (now - last) / 1000
      last = now
      const el = box.current
      if (!el) return
      if (!mascotDirector.toggles.roam || roamArea.value === 'off') {
        if (wasOn) {
          el.style.display = 'none'
          mascotController.dispatch({ type: 'pose', pose: 'stand', facing: 1 })
          wasOn = false
        }
        return
      }
      if (!wasOn) {
        el.style.display = ''
        wasOn = true
        remeasure()
      }
      const s = mascotController.getInputs()
      const fresh = cursor && now - cursor.at < CURSOR_FRESH_MS ? cursor : null
      roamer.style = moveSettings.style
      roamer.calm = moveSettings.calm
      fx.update(dt)
      roamer.tick(dt, {
        perches,
        viewport: vp,
        cursor: fresh,
        state: s.state,
        busy: s.state === 'thinking' || s.state === 'worried' || s.state === 'talking'
      })
      zapState.st.runner = roamer.zap
      // Faint afterimage at the spot it just left, fading in ~300 ms (skipped in calm mode, and costs nothing otherwise).
      const gone = roamer.zap?.left
      const gh = ghost.current
      if (gone && gh && !moveSettings.calm) {
        gh.style.transform = `translate(${Math.round(gone.x - dims.current.w / 2)}px, ${Math.round(gone.y - dims.current.h * GROUND)}px)`
        gh.style.width = `${dims.current.w}px`
        gh.style.height = `${dims.current.h}px`
        gh.animate([{ opacity: 0.45 }, { opacity: 0 }], { duration: 300, easing: 'ease-out' })
      }
      el.style.transform = `translate(${Math.round(roamer.x - dims.current.w / 2)}px, ${Math.round(roamer.y - dims.current.h * GROUND)}px)`
      mascotController.dispatch({ type: 'pose', pose: roamer.pose, facing: roamer.facing })
      // The hit area exists only while the visible figure stands still: nothing is clickable at the old spot or mid-zap.
      const st = !roamer.moving && fx.view === null
      if (st !== lastSettled) {
        lastSettled = st
        setSettled(st)
      }
      const sd = roamer.x > vp.w - 260 ? 'l' : 'r'
      if (sd !== lastSide) {
        lastSide = sd
        setSide(sd)
      }
    }
    raf = requestAnimationFrame(loop)
    const timer = window.setInterval(remeasure, MEASURE_MS)
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('resize', remeasure)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(timer)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('resize', remeasure)
      offWatch()
      offGoto()
      offSession()
      document.removeEventListener('visibilitychange', onVisible)
      if (askTimer.current) window.clearTimeout(askTimer.current)
    }
  }, [])

  const act = (a: AskAction): void => {
    closeAsk.current(a.id !== 'dismiss')
    if (a.id !== 'dismiss') onAction(a)
  }

  return (
    <div className="roam-layer" data-testid="roam-layer">
      <div className="roam-ghost" ref={ghost} aria-hidden />
      <div className="roam-char" ref={box} style={{ width: charW, height: charH }}>
        <SpriteMascot size={charH} fps={petFps()} pet zap={zapState.source} />
        {settled && (
          <button
            type="button"
            className="roam-hit"
            tabIndex={-1}
            aria-label="Poke the mascot"
            data-testid="roam-hit"
            onPointerDown={(e) => {
              const r = e.currentTarget.parentElement!.getBoundingClientRect()
              stroke.current = { head: isAtHead(e.clientY - r.top, r.height) ? new PatStroke() : null, patted: false }
            }}
            onPointerMove={(e) => {
              const r = e.currentTarget.parentElement!.getBoundingClientRect()
              if (e.buttons !== 1 || !isAtHead(e.clientY - r.top, r.height)) return
              if (!stroke.current.head?.move(e.clientX, performance.now())) return
              stroke.current.patted = true
              mascotDirector.headPat()
            }}
            onClick={() => {
              if (!stroke.current.patted) mascotDirector.poke()
              stroke.current.patted = false
            }}
          />
        )}
        {(ask || line) && (
          <div className={`roam-bubble ${side}`}>
            {ask ? (
              <div className="roam-ask" role="dialog" aria-label="Mascot question" data-testid="roam-ask">
                <span>{ask.text}</span>
                <span className="roam-ask-buttons">
                  {ask.buttons.map((b) => (
                    <button key={b.label} className={`btn small${b.action.id === 'dismiss' ? '' : ' primary'}`} onClick={() => act(b.action)}>
                      {b.label}
                    </button>
                  ))}
                </span>
              </div>
            ) : (
              <span className="speech-bubble roam-line">{line?.text}</span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
