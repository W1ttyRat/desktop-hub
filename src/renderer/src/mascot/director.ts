import type { SessionEvent } from '@shared/ipc'
import type { BondGain } from '@shared/bond'
import type { Task, TaskState } from '@shared/tasks'
import { defaultToggles, type MascotState, type MascotSystemEvent, type MascotToggles } from '@shared/mascot'
import type { PersonaEvent } from '@shared/persona'
import { BreakTracker, NO_BREAK, sanitizeBreakSettings, type BreakAction, type BreakSettings, type BreakState } from '@shared/breaks'
import { ReactionGate, type ReactionLevel, type ReactionSpec } from '@shared/reactions'
import { MascotController, mascotController } from './MascotController'

/** Timings in ms. */
export const T = {
  talkingGrace: 1500,
  happyHold: 3000,
  sadHold: 4000,
  pettingHold: 2000,
  pokeHold: 1200,
  notifyHold: 2500,
  greetHold: 3000,
  bored: 20_000,
  sleepAfter: 60_000,
  sleepAfterNight: 30_000,
  pointerQuiet: 5000,
  /** Petting = this many horizontal direction changes within the window. */
  pettingTurns: 4,
  pettingWindow: 1500,
  /** Phase 73: the mood after a mini-game ends. */
  gameHold: 4000,
  /** Phase 72: extra happy time per bond level after a head pat. */
  patBonus: 400,
  togetherStep: 60_000
}

/** Phase 31: count a poke / praise in the event log (kind only). Silent where there is no window (tests). */
function logInteraction(kind: 'poke' | 'praise'): void {
  try {
    if (typeof window !== 'undefined') void window.hub?.stats?.log(kind)
  } catch {
    /* statistics are optional */
  }
}

/** Cooldown/priority per persona reaction (phase 24). Cooldowns are for the "normal" level. */
const SPECS: Record<PersonaEvent, ReactionSpec> = {
  permission: { cooldown: 0, priority: 'important' },
  error: { cooldown: 0, priority: 'important' },
  done: { cooldown: 0, priority: 'important' },
  offline: { cooldown: 0, priority: 'important' },
  online: { cooldown: 0, priority: 'normal' },
  notification: { cooldown: 4000, priority: 'normal' },
  morning: { cooldown: 0, priority: 'normal' },
  poke: { cooldown: 0, priority: 'normal' },
  petted: { cooldown: 6000, priority: 'normal' },
  sleepy: { cooldown: 0, priority: 'normal' },
  multitask: { cooldown: 10_000, priority: 'normal' },
  hover: { cooldown: 25_000, priority: 'normal' },
  wake: { cooldown: 15_000, priority: 'normal' },
  praise: { cooldown: 3000, priority: 'important' },
  break: { cooldown: 0, priority: 'normal' },
  breakover: { cooldown: 0, priority: 'important' },
  todo: { cooldown: 20_000, priority: 'normal' },
  dirty: { cooldown: 120_000, priority: 'normal' },
  remark: { cooldown: 60_000, priority: 'normal' },
  stat: { cooldown: 600_000, priority: 'normal' },
  goodmove: { cooldown: 8000, priority: 'normal' },
  gamewon: { cooldown: 0, priority: 'important' },
  gamelost: { cooldown: 0, priority: 'important' },
  gamedraw: { cooldown: 0, priority: 'important' }
}

/** Phase 73: what happened in a mini-game, from the user's side. */
export type GameEvent = 'move' | 'good' | 'won' | 'lost' | 'draw'

/** The mascot is the opponent: pleased when it wins, down when it loses. */
const GAME_END: Record<'won' | 'lost' | 'draw', { state: MascotState; line: PersonaEvent }> = {
  won: { state: 'sad', line: 'gamewon' },
  lost: { state: 'happy', line: 'gamelost' },
  draw: { state: 'thinking', line: 'gamedraw' }
}

/** Gaze distance (in reach units) below which the cursor counts as "close", and above which it is "away" again. */
export const HOVER_NEAR = 0.45
export const HOVER_FAR = 1.2

interface Hold {
  state: MascotState
  until: number
}

interface TabActivity {
  running: boolean
  pending: Set<string>
  lastTextAt: number
}

export const isNight = (hour: number): boolean => hour >= 23 || hour < 6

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
  /** Phase 73: "Play" on the break countdown; set by the app, which opens the Games page. */
  onPlay: (() => void) | null = null
  private togetherAt: number
  private sleepyFired = false
  private tabs = new Map<string, TabActivity>()
  private resultHold: Hold | null = null
  private interactHold: Hold | null = null
  private systemHold: Hold | null = null
  private lastActivityAt: number
  private lastPointerAt = -Infinity
  private lastDesired: MascotState | null = null
  private speaking = false
  private dragging = false
  private turns: number[] = []
  private lastDx = 0
  private lastX: number | null = null
  private nextBlinkAt = 0
  private nextWanderAt = 0
  private lastHour = -1
  private scriptStates = new Map<string, TaskState>()
  private lastActive = 0
  private hoverArmed = true
  private gate: ReactionGate
  private breaks: BreakTracker
  private breakSettingsValue: BreakSettings = sanitizeBreakSettings(null)
  private breakStateValue: BreakState = NO_BREAK
  private breakListeners = new Set<() => void>()

  constructor(
    private c: MascotController = mascotController,
    private now: () => number = Date.now,
    private rand: () => number = Math.random,
    private hour: () => number = () => new Date().getHours()
  ) {
    this.gate = new ReactionGate(SPECS, now)
    this.breaks = new BreakTracker(now)
    this.lastActivityAt = now()
    this.togetherAt = this.lastActivityAt
    this.nextBlinkAt = this.lastActivityAt + this.blinkGap()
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
    this.interactHold = { state: 'happy', until: this.now() + T.happyHold }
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

  configureBreaks(s: BreakSettings): void {
    this.breakSettingsValue = sanitizeBreakSettings(s)
    this.breaks.enabled = this.breakSettingsValue.enabled
    this.breaks.workMs = this.breakSettingsValue.workMinutes * 60_000
    if (!this.breaks.enabled && this.breakState.phase === 'offer') this.setBreakState(NO_BREAK)
  }

  get breakSettings(): BreakSettings {
    return this.breakSettingsValue
  }

  /** Offer / countdown / over. The same object until it changes (for useSyncExternalStore). */
  get breakState(): BreakState {
    return this.breakStateValue
  }

  readonly getBreakState = (): BreakState => this.breakStateValue

  readonly subscribeBreak = (l: () => void): (() => void) => {
    this.breakListeners.add(l)
    return () => this.breakListeners.delete(l)
  }

  private setBreakState(s: BreakState): void {
    this.breakStateValue = s
    for (const l of this.breakListeners) l()
  }

  /** A button on the break card (HUD or desktop pet). One that does not fit the current phase is ignored. */
  breakAction(a: BreakAction): void {
    const phase = this.breakState.phase
    if (a === 'start' && phase === 'offer') {
      this.setBreakState({ phase: 'running', endsAt: this.now() + this.breakSettings.breakMinutes * 60_000 })
    } else if (a === 'snooze' && phase === 'offer') {
      this.breaks.postpone()
      this.setBreakState(NO_BREAK)
    } else if (a === 'cancel' && phase === 'running') {
      this.breaks.fired() // the next reminder comes after another full stretch of work
      this.setBreakState(NO_BREAK)
    } else if (a === 'play' && phase === 'running') {
      this.onPlay?.()
    } else if (a === 'dismiss' && phase === 'over') {
      this.setBreakState(NO_BREAK)
    }
  }

  /** Hold reminders back for a while ("snooze"). */
  snoozeBreaks(): void {
    if (this.breakState.phase === 'offer') this.breakAction('snooze')
    else this.breaks.snooze()
  }

  get breaksSnoozed(): boolean {
    return this.breaks.snoozed
  }

  /** "Remind me now": the same offer a due reminder makes, even when reminders are off or snoozed. */
  triggerBreak(): void {
    if (this.breakState.phase !== 'running') this.offerBreak()
  }

  private offerBreak(): void {
    this.breaks.fired()
    this.setBreakState({ phase: 'offer' })
    this.speak?.('break')
  }

  private checkBreak(): void {
    const s = this.breakState
    if (s.phase === 'running') {
      if (this.now() >= s.endsAt) this.finishBreak()
      return
    }
    if (s.phase === 'offer' || !this.breaks.due(this.permissionPending())) return
    // Goes through the gate like every bubble; if it is refused the reminder stays due and is retried next tick.
    if (this.gate.allow('break')) this.offerBreak()
  }

  private finishBreak(): void {
    this.touch() // wakes the mascot up for the announcement
    this.breaks.reset()
    this.setBreakState({ phase: 'over' })
    this.c.dispatch({ type: 'poke' })
    this.interactHold = { state: 'happy', until: this.now() + T.happyHold }
    this.speak?.('breakover')
  }

  private permissionPending(): boolean {
    for (const tab of this.tabs.values()) if (tab.pending.size) return true
    return false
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
    if (!v && k === 'activity') {
      this.tabs.clear()
      this.resultHold = null
    }
    if (!v && k === 'interactions') {
      this.interactHold = null
      this.dragging = false
      this.c.dispatch({ type: 'look', x: 0, y: 0 })
    }
    if (!v && k === 'system') this.systemHold = null
    this.apply()
  }

  // ---- 6a: Claude activity (fed from the session event stream) ----
  onSession(e: SessionEvent): void {
    if (!this.toggles.activity) return
    const t = this.now()
    this.touch()
    const tab = this.tabs.get(e.tabId) ?? { running: false, pending: new Set<string>(), lastTextAt: -Infinity }
    this.tabs.set(e.tabId, tab)
    switch (e.kind) {
      case 'status':
        tab.running = e.status === 'running'
        if (e.status === 'error') {
          this.resultHold = { state: 'sad', until: t + T.sadHold }
          this.say('error')
        }
        if (e.status === 'closed') this.tabs.delete(e.tabId)
        break
      case 'user':
        tab.running = true
        break
      case 'text':
        tab.running = true
        tab.lastTextAt = t
        break
      case 'tool_use':
        tab.running = true
        break
      case 'permission_request':
        tab.pending.add(e.requestId)
        this.say('permission')
        break
      case 'permission_resolved':
        tab.pending.delete(e.requestId)
        break
      case 'result':
        tab.running = false
        this.resultHold = e.isError
          ? { state: 'sad', until: t + T.sadHold }
          : { state: 'happy', until: t + T.happyHold }
        if (!e.isError) this.bond?.add('session')
        this.say(e.isError ? 'error' : 'done')
        break
    }
    this.apply()
  }

  // ---- phase 15: cross-project summary (sessions of every project + saved scripts) ----
  /**
   * Called with the whole task list on every change. Sessions already drive the mascot through `onSession`;
   * this adds what that stream cannot see: scripts and Claude sessions outside the hub (treated like a tab: busy
   * while running, worried while waiting, happy/sad at the end) and a "juggling several things" remark when the
   * number of active tasks rises to two or more.
   */
  onTasks(tasks: readonly Task[]): void {
    if (!this.toggles.activity) {
      this.scriptStates.clear()
      this.lastActive = 0
      return
    }
    const t = this.now()
    const seen = new Set<string>()
    for (const task of tasks) {
      if (task.kind !== 'script' && !task.outside) continue
      const key = `task:${task.id}`
      seen.add(key)
      const prev = this.scriptStates.get(key)
      this.scriptStates.set(key, task.state)
      const tab = this.tabs.get(key) ?? { running: false, pending: new Set<string>(), lastTextAt: -Infinity }
      this.tabs.set(key, tab)
      tab.running = task.state === 'running'
      if (tab.running && prev !== 'running') this.touch() // wakes a sleeping mascot
      const request = task.state === 'waiting' ? (task.permission?.requestId ?? '') : null
      if (request !== null && !tab.pending.has(request)) {
        this.touch()
        this.say('permission')
      }
      tab.pending = new Set(request === null ? [] : [request])
      if ((prev === 'running' || prev === 'waiting') && (task.state === 'done' || task.state === 'failed')) {
        this.touch()
        const failed = task.state === 'failed'
        this.resultHold = { state: failed ? 'sad' : 'happy', until: t + (failed ? T.sadHold : T.happyHold) }
        if (!failed && task.outside) this.bond?.add('session')
        this.say(failed ? 'error' : 'done')
      }
    }
    for (const key of [...this.scriptStates.keys()]) {
      if (seen.has(key)) continue
      this.scriptStates.delete(key)
      this.tabs.delete(key)
    }
    const active = tasks.filter((x) => x.state === 'running' || x.state === 'waiting').length
    if (active >= 2 && this.lastActive < 2) {
      this.touch()
      this.say('multitask')
    }
    this.lastActive = active
    this.apply()
  }

  // ---- 6b: interactions ----
  /** Pointer position normalised to [-1, 1] relative to the mascot centre. */
  pointer(x: number, y: number, overMascot: boolean): void {
    if (!this.toggles.interactions) return
    this.lastPointerAt = this.now()
    this.userActive()
    this.c.dispatch({ type: 'look', x, y })
    if (overMascot) this.detectPetting(x)
    else this.lastX = null
    this.apply()
  }

  // ---- phase 24: pet mode (cursor polled by main; positions only, nothing is stored) ----
  /** Gaze from the global cursor relative to the pet, plus its distance in reach units. */
  petCursor(g: { x: number; y: number; dist: number }): void {
    const t = this.now()
    this.userActive() // any cursor movement means the user is back
    if (this.toggles.interactions) {
      this.c.dispatch({ type: 'look', x: g.x, y: g.y })
      if (g.dist < 2) this.lastPointerAt = t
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
    const wasSleeping = this.toggles.idle && this.sleeping(this.now())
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
    this.lastX = null
  }

  poke(): void {
    if (!this.toggles.interactions) return
    this.touch()
    logInteraction('poke')
    this.c.dispatch({ type: 'poke' })
    this.interactHold = { state: 'thinking', until: this.now() + T.pokeHold }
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
    this.interactHold = { state: 'happy', until: this.now() + T.pettingHold + level * T.patBonus }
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
    if (!this.sleeping(t) || this.tabsBusy()) this.bond?.add('minute')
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
    if (this.lastX !== null) {
      const dx = x - this.lastX
      if (Math.abs(dx) > 0.02) {
        if (this.lastDx !== 0 && Math.sign(dx) !== Math.sign(this.lastDx)) this.turns.push(t)
        this.lastDx = dx
      }
    }
    this.lastX = x
    this.turns = this.turns.filter((ts) => t - ts <= T.pettingWindow)
    if (this.turns.length >= T.pettingTurns) {
      this.turns = []
      this.interactHold = { state: 'happy', until: t + T.pettingHold }
      this.say('petted')
    }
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
    if (this.resultHold && t >= this.resultHold.until) this.resultHold = null
    if (this.interactHold && t >= this.interactHold.until) this.interactHold = null
    if (this.systemHold && t >= this.systemHold.until) this.systemHold = null

    const h = this.hour()
    if (this.toggles.system && this.lastHour !== -1 && h !== this.lastHour && h >= 6 && h < 10 && this.lastHour < 6) {
      this.systemHold = { state: 'happy', until: t + T.greetHold } // good morning
      this.say('morning')
    }
    this.lastHour = h
    this.together(t)
    if (this.tabsBusy()) this.breaks.activity() // waiting on Claude is still time at the PC
    this.checkBreak()

    if (this.toggles.idle && !this.tabsBusy() && !this.dragging) this.idleLife(t)
    this.apply()
  }

  private idleLife(t: number): void {
    if (this.sleeping(t)) {
      if (!this.sleepyFired) {
        this.sleepyFired = true
        this.say('sleepy')
      }
      return
    }
    if (t >= this.nextBlinkAt) {
      this.c.dispatch({ type: 'blink' })
      this.nextBlinkAt = t + this.blinkGap()
    }
    const bored = t - this.lastActivityAt >= T.bored
    const pointerQuiet = !this.toggles.interactions || t - this.lastPointerAt >= T.pointerQuiet
    if (bored && pointerQuiet && t >= this.nextWanderAt) {
      this.c.dispatch({ type: 'look', x: this.rand() * 1.6 - 0.8, y: this.rand() * 0.8 - 0.4 })
      this.nextWanderAt = t + 3000 + this.rand() * 3000
    }
  }

  private blinkGap(): number {
    return 2500 + this.rand() * 3500
  }

  private sleeping(t: number): boolean {
    const after = isNight(this.hour()) ? T.sleepAfterNight : T.sleepAfter
    return t - this.lastActivityAt >= after
  }

  private touch(): void {
    this.breaks.activity()
    this.lastActivityAt = this.now()
    this.sleepyFired = false
  }

  private tabsBusy(): boolean {
    for (const tab of this.tabs.values()) if (tab.running || tab.pending.size) return true
    return false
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
      let running = false
      let talking = false
      for (const tab of this.tabs.values()) {
        if (tab.pending.size) return 'worried'
        if (tab.running) {
          running = true
          if (t - tab.lastTextAt < T.talkingGrace) talking = true
        }
      }
      if (running) return talking ? 'talking' : 'thinking'
      if (this.resultHold) return this.resultHold.state
    }
    if (this.toggles.interactions) {
      if (this.dragging) return 'worried'
      if (this.interactHold) return this.interactHold.state
    }
    if (this.toggles.system && this.systemHold) return this.systemHold.state
    if (this.toggles.idle) return this.sleeping(t) ? 'sleeping' : 'idle'
    return null
  }

  private apply(): void {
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
