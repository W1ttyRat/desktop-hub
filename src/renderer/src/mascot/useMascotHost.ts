import { useEffect } from 'react'
import { defaultToggles, type MascotToggles } from '@shared/mascot'
import { mascotDirector } from './director'
import { mascotController } from './MascotController'
import { defaultPersonaSettings, PersonaSpeaker, type PersonaSettings } from './speaker'

const KEY = 'mascot.toggles'

export function loadToggles(): MascotToggles {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<MascotToggles>
    return {
      activity: raw.activity ?? defaultToggles.activity,
      interactions: raw.interactions ?? defaultToggles.interactions,
      idle: raw.idle ?? defaultToggles.idle,
      system: raw.system ?? defaultToggles.system
    }
  } catch {
    return { ...defaultToggles }
  }
}

export function saveToggle(k: keyof MascotToggles, v: boolean): void {
  mascotDirector.setToggle(k, v)
  try {
    localStorage.setItem(KEY, JSON.stringify(mascotDirector.toggles))
  } catch {
    /* storage unavailable: the toggle still applies for this run */
  }
}

const PERSONA_KEY = 'persona.settings'

/** The one bubble owner; fresh lines go through the main process (never the renderer) so keys stay there. */
export const personaSpeaker = new PersonaSpeaker((e) => window.hub.persona.freshLine(e))
mascotDirector.speak = personaSpeaker.say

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
    const push = (): void => window.hub.pet.pushInputs(mascotController.getInputs())
    push()
    const unsubPet = mascotController.subscribe(push)
    return () => {
      unsubPet()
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
