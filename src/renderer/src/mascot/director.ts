// The mascot director: the entry point that turns app events into mascot inputs, layer by layer.
import type { Expression } from '@shared/mascot/expression'
import type { SessionEvent } from '@shared/ipc'
import type { BondGain } from '@shared/mascot/bond'
import type { Task } from '@shared/notifications/tasks'
import { defaultToggles, type MascotState, type MascotSystemEvent, type MascotToggles } from '@shared/mascot/mascot'
import type { PersonaEvent } from '@shared/mascot/persona'
import { ReactionGate, type ReactionLevel } from '@shared/mascot/reactions'
import { MascotController, mascotController } from './MascotController'
import { GAME_END, HOVER_FAR, HOVER_NEAR, SPECS, T, type GameEvent, type Hold } from './directorConfig'
import { ActivityLayer } from './activityLayer'
import { BreakReminders } from './breakReminders'
import { IdleLife } from './idleLife'
import { PettingDetector } from './pettingDetector'

export { T, type GameEvent } from './directorConfig'

/** Phase 31: count a poke / praise in the event log (kind only). Silent where there is no window (tests). */
function logInteraction(kind: 'poke' | 'praise'): void {
  try {
    if (typeof window !== 'undefined') void window.hub?.stats?.log(kind)
  } catch {
    /* statistics are optional */
  }
}

/**
 * Turns the world into mascot inputs. Free of timers and DOM: time comes from `now`, randomness from `rand`,
 * and `tick()` is called by the host. Priority, high to low:
 * permission (worried) > running (thinking/talking) > result hold (happy/sad) > interaction hold > system hold > idle life.
 * Each group is gated by its own toggle; a layer whose toggle is off contributes nothing.
 */
export class MascotDirector {
  toggles: MascotToggles = { ...defaultToggles }
  /** Phase 7: set by the persona bubble. Called only for events the enabled layers produced. */
  speak: ((e: PersonaEvent) => void) | null = null
  /** Phase 72: the current character's bond, set by the host. */
  bond: { add(gain: BondGain): void; level(): number } | null = null
  private togetherAt: number
  private interactHold: Hold | null = null
  private pokes = 0
  private pokedAt = -Infinity
  private lastExpression: Expression | null = null
  private systemHold: Hold | null = null
  private lastDesired: MascotState | null = null
  private speaking = false
  private dragging = false
  private lastHour = -1
  private hoverArmed = true
  private gate: ReactionGate
  private activity: ActivityLayer
  private idle: IdleLife
  private petting = new PettingDetector()
  readonly breaks: BreakReminders

  constructor(
    private c: MascotController = mascotController,
    private now: () => number = Date.now,
    rand: () => number = Math.random,
    private hour: () => number = () => new Date().getHours()
  ) {
    this.gate = new ReactionGate(SPECS, now)
    this.activity = new ActivityLayer({
      now,
      touch: () => this.touch(),
      say: (e) => this.say(e),
      sessionDone: () => this.bond?.add('session')
    })
    this.breaks = new BreakReminders({
      now,
      touch: () => this.touch(),
      allow: () => this.gate.allow('break'),
      announceOffer: () => {
        this.interactHold = { state: 'idle', expression: 'sleepy', until: this.now() + T.greetHold }
        this.speak?.('break')
      },
      announceOver: () => {
        this.c.dispatch({ type: 'poke' })
        this.interactHold = { state: 'happy', until: this.now() + T.happyHold }
        this.speak?.('breakover')
      }
    })
    this.togetherAt = now()
    this.idle = new IdleLife(c, this.togetherAt, rand, hour)
  }

  /** calm / normal / lively: scales every cooldown. */
  setLevel(l: ReactionLevel): void {
    this.gate.level = l
  }

  // ---- phase 26: praise + break reminders ----
  /** Phase 31: a notable stat (record cost day, spike). Goes through the central gate; the caller limits it to once a day. */
  statRemark(): boolean {
    if (!this.toggles.activity || !this.gate.allow('stat')) return false
    this.speak?.('stat')
    return true
  }

  /** The user praises the mascot (button / palette). Returns false when switched off or still cooling down. */
  praise(): boolean {
    if (!this.toggles.praise) return false
    if (!this.gate.allow('praise')) return false
    logInteraction('praise')
    this.touch()
    this.c.dispatch({ type: 'poke' })
    this.interactHold = { state: 'happy', expression: 'proud', until: this.now() + T.happyHold }
    this.speak?.('praise')
    this.apply()
    return true
  }

  /** Phase 27: a remark from the roaming layer. Off with the roam toggle; still goes through the central gate. */
  remark(e: PersonaEvent): boolean {
    if (!this.toggles.roam || !this.gate.allow(e)) return false
    this.speak?.(e)
    return true
  }

  get level(): ReactionLevel {
    return this.gate.level
  }

  /** Every bubble goes through the central gate. */
  private say(e: PersonaEvent): void {
    if (this.gate.allow(e)) this.speak?.(e)
  }

  setToggle(k: keyof MascotToggles, v: boolean): void {
    this.toggles = { ...this.toggles, [k]: v }
    if (!v && k === 'activity') this.activity.clear()
    if (!v && k === 'interactions') {
      this.interactHold = null
      this.dragging = false
      this.c.dispatch({ type: 'look', x: 0, y: 0 })
    }
    if (!v && k === 'system') this.systemHold = null
    this.apply()
  }

  // ---- 6a: Claude activity ----
  onSession(e: SessionEvent): void {
    if (!this.toggles.activity) return
    this.activity.onSession(e)
    this.apply()
  }

  /** Phase 15: the whole task list, on every change. */
  onTasks(tasks: readonly Task[]): void {
    if (!this.toggles.activity) {
      this.activity.forgetTasks()
      return
    }
    this.activity.onTasks(tasks)
    this.apply()
  }

  // ---- 6b: interactions ----
  /** Pointer position normalised to [-1, 1] relative to the mascot centre. */
  pointer(x: number, y: number, overMascot: boolean): void {
    if (!this.toggles.interactions) return
    this.idle.lastPointerAt = this.now()
    this.userActive()
    this.c.dispatch({ type: 'look', x, y })
    if (overMascot) this.detectPetting(x)
    else this.petting.leave()
    this.apply()
  }

  // ---- phase 24: pet mode (cursor polled by main; positions only, nothing is stored) ----
  /** Gaze from the global cursor relative to the pet, plus its distance in reach units. */
  petCursor(g: { x: number; y: number; dist: number }): void {
    const t = this.now()
    this.userActive() // any cursor movement means the user is back
    if (this.toggles.interactions) {
      this.c.dispatch({ type: 'look', x: g.x, y: g.y })
      if (g.dist < 2) this.idle.lastPointerAt = t
    }
    if (g.dist >= HOVER_FAR) this.hoverArmed = true
    else if (g.dist < HOVER_NEAR && this.hoverArmed) {
      this.hoverArmed = false
      if (this.toggles.petHover && this.gate.allow('hover')) {
        this.c.dispatch({ type: 'poke' })
        this.interactHold = { state: 'thinking', until: t + T.pokeHold }
        this.speak?.('hover')
      }
    }
    this.apply()
  }

  /** Pet hidden (HUD is back) or cursor tracking stopped: stand straight again. */
  petCursorGone(): void {
    this.hoverArmed = true
    if (this.toggles.interactions) this.c.dispatch({ type: 'look', x: 0, y: 0 })
  }

  /** The pet was clicked (main is about to bring the HUD back). */
  petClicked(): void {
    if (!this.toggles.petClick || !this.toggles.interactions) return
    if (!this.gate.allow('click')) return
    this.poke()
  }

  /** User input after a long rest: wake up. Must run before `touch()` resets the idle clock. */
  private userActive(): void {
    const wasSleeping = this.toggles.idle && this.idle.sleeping(this.now())
    this.touch()
    if (wasSleeping && this.toggles.petWake && this.gate.allow('wake')) {
      this.c.dispatch({ type: 'blink' })
      this.interactHold = { state: 'happy', until: this.now() + T.pokeHold }
      this.speak?.('wake')
    }
  }

  pointerLeft(): void {
    if (!this.toggles.interactions) return
    this.c.dispatch({ type: 'look', x: 0, y: 0 })
    this.petting.leave()
  }

  poke(): void {
    if (!this.toggles.interactions) return
    this.touch()
    logInteraction('poke')
    this.c.dispatch({ type: 'poke' })
    const t = this.now()
    this.pokes = t - this.pokedAt < T.annoyedWithin ? this.pokes + 1 : 1
    this.pokedAt = t
    this.interactHold =
      this.pokes >= T.annoyedPokes
        ? { state: 'thinking', expression: 'annoyed', until: t + T.greetHold }
        : { state: 'thinking', until: t + T.pokeHold }
    this.say('poke')
    this.apply()
  }

  /** Phase 72: a stroke over the head. A higher bond gets a longer happy reaction and more effects. */
  headPat(): void {
    if (!this.toggles.interactions) return
    this.touch()
    this.bond?.add('pat')
    const level = this.bond?.level() ?? 0
    this.c.dispatch({ type: 'pat', level })
    this.interactHold = { state: 'happy', expression: 'shy', until: this.now() + T.pettingHold + level * T.patBonus }
    this.say('petted')
    this.apply()
  }

  /** Phase 73: a move or the end of a mini-game. Every one keeps the mascot awake; only a win adds to the bond. */
  game(e: GameEvent): void {
    this.touch()
    if (e === 'won') this.bond?.add('game')
    if (e !== 'move' && this.toggles.interactions) {
      if (e === 'good') {
        if (this.gate.allow('goodmove')) {
          this.c.dispatch({ type: 'poke' })
          this.interactHold = { state: 'happy', until: this.now() + T.pokeHold }
          this.speak?.('goodmove')
        }
      } else {
        const end = GAME_END[e]
        this.c.dispatch({ type: 'poke' })
        this.interactHold = { state: end.state, until: this.now() + T.gameHold }
        this.say(end.line)
      }
    }
    this.apply()
  }

  /** One bond step for every full minute the mascot is awake. */
  private together(t: number): void {
    if (t - this.togetherAt < T.togetherStep) return
    this.togetherAt = t
    if (!this.idle.sleeping(t) || this.activity.busy()) this.bond?.add('minute')
  }

  dragStart(): void {
    if (!this.toggles.interactions) return
    this.dragging = true
    this.touch()
    this.apply()
  }

  dragEnd(): void {
    if (!this.dragging) return
    this.dragging = false
    this.touch()
    this.c.dispatch({ type: 'poke' })
    this.interactHold = { state: 'happy', until: this.now() + T.pokeHold }
    this.apply()
  }

  private detectPetting(x: number): void {
    const t = this.now()
    if (!this.petting.move(x, t)) return
    this.interactHold = { state: 'happy', expression: 'shy', until: t + T.pettingHold }
    this.say('petted')
  }

  // ---- 6d: system events ----
  onSystem(e: MascotSystemEvent): void {
    if (!this.toggles.system) return
    const t = this.now()
    this.touch()
    if (e.type === 'notification') {
      this.c.dispatch({ type: 'poke' })
      this.systemHold = { state: 'thinking', until: t + T.notifyHold }
      this.say('notification')
    } else if (e.type === 'briefing') {
      this.systemHold = { state: 'happy', until: t + T.greetHold }
      this.say('morning')
    } else if (e.value) {
      this.systemHold = { state: 'happy', until: t + T.greetHold }
      this.say('online')
    } else {
      this.systemHold = { state: 'sad', until: Infinity }
      this.say('offline')
    }
    this.apply()
  }

  // ---- clock: holds expire, idle life runs, time of day ----
  tick(): void {
    const t = this.now()
    this.activity.expire(t)
    if (this.interactHold && t >= this.interactHold.until) this.interactHold = null
    if (this.systemHold && t >= this.systemHold.until) this.systemHold = null

    const h = this.hour()
    if (this.toggles.system && this.lastHour !== -1 && h !== this.lastHour && h >= 6 && h < 10 && this.lastHour < 6) {
      this.systemHold = { state: 'happy', until: t + T.greetHold } // good morning
      this.say('morning')
    }
    this.lastHour = h
    this.together(t)
    if (this.activity.busy()) this.breaks.activity() // waiting on Claude is still time at the PC
    this.breaks.check(this.activity.permissionPending())

    if (this.toggles.idle && !this.activity.busy() && !this.dragging) {
      this.idle.run(t, this.toggles.interactions, () => this.say('sleepy'))
    }
    this.apply()
  }

  private touch(): void {
    this.breaks.activity()
    this.idle.touch(this.now())
  }

  /** Phase 10: while a spoken reply plays the mascot talks (its mouth comes from the viseme stream), whatever else is going on. */
  setSpeaking(v: boolean): void {
    if (this.speaking === v) return
    this.speaking = v
    this.touch()
    this.apply()
  }

  /** The state the enabled layers want right now, or null when no layer has an opinion. */
  desired(): MascotState | null {
    if (this.speaking) return 'talking'
    const t = this.now()
    if (this.toggles.activity) {
      const state = this.activity.desired(t)
      if (state) return state
    }
    if (this.toggles.interactions) {
      if (this.dragging) return 'worried'
      if (this.interactHold) return this.interactHold.state
    }
    if (this.toggles.system && this.systemHold) return this.systemHold.state
    if (this.toggles.idle) return this.idle.sleeping(t) ? 'sleeping' : 'idle'
    return null
  }

  /** The face of whichever layer decides the state. */
  private expression(): Expression | null {
    if (this.toggles.activity && this.activity.desired(this.now())) return this.activity.expression()
    if (this.toggles.interactions && !this.dragging) return this.interactHold?.expression ?? null
    return null
  }

  private apply(): void {
    const x = this.expression()
    if (x !== this.lastExpression) {
      this.lastExpression = x
      this.c.dispatch({ type: 'expression', expression: x })
    }
    const d = this.desired()
    if (d === this.lastDesired) return
    const hadOpinion = this.lastDesired !== null
    this.lastDesired = d
    // Once no layer has an opinion we stay hands-off (the debug panel may drive by hand), after one reset to idle.
    if (d) this.c.dispatch({ type: 'setState', state: d })
    else if (hadOpinion) this.c.dispatch({ type: 'setState', state: 'idle' })
  }
}

export const mascotDirector = new MascotDirector()
