import { useEffect } from 'react'
import { defaultToggles, type MascotToggles } from '@shared/mascot/mascot'
import { readBreakSettings, type BreakSettings } from '@shared/pet/breaks'
import { REACTION_LEVELS, type ReactionLevel } from '@shared/mascot/reactions'
import { mascotDirector } from './director'
import { addToBond, currentLevel } from './bondStore'
import { mascotController } from './MascotController'
import { getCharacter, subscribeCharacter } from './characters'
import { nowPlaying } from './mediaState'
import { applySizes, loadSizes } from './scaleSetting'
import { syncMoveToPet } from './roamSettings'
import { defaultPersonaSettings, PersonaSpeaker, type PersonaSettings } from './speaker'

const KEY = 'mascot.toggles'

export function loadToggles(): MascotToggles {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<MascotToggles>
    return {
      activity: raw.activity ?? defaultToggles.activity,
      interactions: raw.interactions ?? defaultToggles.interactions,
      idle: raw.idle ?? defaultToggles.idle,
      system: raw.system ?? defaultToggles.system,
      petHover: raw.petHover ?? defaultToggles.petHover,
      petClick: raw.petClick ?? defaultToggles.petClick,
      petWake: raw.petWake ?? defaultToggles.petWake,
      praise: raw.praise ?? defaultToggles.praise,
      roam: raw.roam ?? defaultToggles.roam
    }
  } catch {
    return { ...defaultToggles }
  }
}

export function saveToggle(k: keyof MascotToggles, v: boolean): void {
  mascotDirector.setToggle(k, v)
  if (k === 'roam') window.hub.pet.setRoam(v)
  try {
    localStorage.setItem(KEY, JSON.stringify(mascotDirector.toggles))
  } catch {
    /* storage unavailable: the toggle still applies for this run */
  }
}

const LEVEL_KEY = 'mascot.level'

export function loadLevel(): ReactionLevel {
  try {
    const v = localStorage.getItem(LEVEL_KEY)
    return (REACTION_LEVELS as readonly string[]).includes(v ?? '') ? (v as ReactionLevel) : 'normal'
  } catch {
    return 'normal'
  }
}

export function saveLevel(l: ReactionLevel): void {
  mascotDirector.setLevel(l)
  try {
    localStorage.setItem(LEVEL_KEY, l)
  } catch {
    /* applies for this run only */
  }
}

const BREAK_KEY = 'mascot.breakSettings'
/** Before phase 62: 'off' | 'normal' | 'often'. Only read to migrate it. */
const LEGACY_BREAK_KEY = 'mascot.breaks'

export function loadBreakSettings(): BreakSettings {
  try {
    return readBreakSettings(localStorage.getItem(BREAK_KEY), localStorage.getItem(LEGACY_BREAK_KEY))
  } catch {
    return readBreakSettings(null, null)
  }
}

export function saveBreakSettings(s: BreakSettings): void {
  mascotDirector.breaks.configure(s)
  try {
    localStorage.setItem(BREAK_KEY, JSON.stringify(mascotDirector.breaks.settings))
  } catch {
    /* applies for this run only */
  }
}

const PERSONA_KEY = 'persona.settings'

/** The one bubble owner; fresh lines go through the main process (never the renderer) so keys stay there. */
export const personaSpeaker = new PersonaSpeaker((e) => window.hub.persona.freshLine(e, currentLevel(), getCharacter()))
subscribeCharacter(() => personaSpeaker.forgetStock())
personaSpeaker.bondLevel = currentLevel
mascotDirector.speak = personaSpeaker.say
mascotDirector.bond = { add: addToBond, level: currentLevel }

export function loadPersonaSettings(): PersonaSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(PERSONA_KEY) ?? '{}') as Partial<PersonaSettings>
    return {
      enabled: raw.enabled ?? defaultPersonaSettings.enabled,
      fresh: raw.fresh ?? defaultPersonaSettings.fresh
    }
  } catch {
    return { ...defaultPersonaSettings }
  }
}

export function savePersonaSettings(s: PersonaSettings): void {
  personaSpeaker.configure(s)
  try {
    localStorage.setItem(PERSONA_KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable: applies for this run only */
  }
}

/** Mounted once in App: restores toggles, runs the director clock, forwards system events and session events. */
export function useMascotHost(): void {
  useEffect(() => {
    const saved = loadToggles()
    for (const k of Object.keys(saved) as (keyof MascotToggles)[]) mascotDirector.setToggle(k, saved[k])
    mascotDirector.setLevel(loadLevel())
    window.hub.pet.setRoam(saved.roam)
    mascotDirector.breaks.configure(loadBreakSettings())
    personaSpeaker.configure(loadPersonaSettings())
    if (!navigator.onLine) mascotDirector.onSystem({ type: 'online', value: false })

    const id = window.setInterval(() => mascotDirector.tick(), 250)
    const on = (): void => mascotDirector.onSystem({ type: 'online', value: true })
    const off = (): void => mascotDirector.onSystem({ type: 'online', value: false })
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    const unsub = window.hub.sessions.onEvent((e) => mascotDirector.onSession(e))
    const unsubPc = window.hub.pcNotify.onEvent(() => mascotDirector.onSystem({ type: 'notification' }))
    const unsubBrief = window.hub.routines.onBriefing(() => mascotDirector.onSystem({ type: 'briefing' }))
    const unsubReport = window.hub.report.onDone(() => mascotDirector.onSystem({ type: 'briefing' }))
    const unsubTasks = window.hub.tasks.onChange((tasks) => mascotDirector.onTasks(tasks))
    // Phase 8: mirror the inputs to the desktop pet (main relays; it only shows while the HUD is away).
    const unsubPat = window.hub.pet.onPatted(() => mascotDirector.headPat())
    const unsubCursor = window.hub.pet.onCursor((g) => (g ? mascotDirector.petCursor(g) : mascotDirector.petCursorGone()))
    const unsubClick = window.hub.pet.onClicked(() => mascotDirector.petClicked())
    // Phase 63: listen before the settings go out; main answers them with what is playing now.
    const unsubMedia = window.hub.pet.onMedia((kind) => (nowPlaying.kind = kind))
    // Pet options and companion settings must reach main even before the roaming layer mounts (signed out).
    syncMoveToPet()
    applySizes(loadSizes(), false)
    const push = (): void => window.hub.pet.pushInputs(mascotController.getInputs())
    push()
    const unsubPet = mascotController.subscribe(push)
    // Phase 62: the pet shows the same break card and sends its buttons back.
    const pushBreak = (): void => window.hub.pet.setBreak(mascotDirector.breaks.state)
    pushBreak()
    const unsubBreak = mascotDirector.breaks.subscribe(pushBreak)
    const unsubBreakEvent = window.hub.pet.onBreakEvent((e) => (e === 'alarm' ? mascotDirector.tick() : mascotDirector.breaks.action(e)))
    return () => {
      unsubBreak()
      unsubBreakEvent()
      unsubPet()
      unsubMedia()
      unsubCursor()
      unsubClick()
      unsubPat()
      window.clearInterval(id)
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      unsub()
      unsubTasks()
      unsubPc()
      unsubBrief()
      unsubReport()
    }
  }, [])
}
