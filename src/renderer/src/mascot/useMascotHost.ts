import { useEffect } from 'react'
import { defaultToggles, type MascotToggles } from '@shared/mascot'
import { mascotDirector } from './director'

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

/** Mounted once in App: restores toggles, runs the director clock, forwards system events and session events. */
export function useMascotHost(): void {
  useEffect(() => {
    const saved = loadToggles()
    for (const k of Object.keys(saved) as (keyof MascotToggles)[]) mascotDirector.setToggle(k, saved[k])
    if (!navigator.onLine) mascotDirector.onSystem({ type: 'online', value: false })

    const id = window.setInterval(() => mascotDirector.tick(), 250)
    const on = (): void => mascotDirector.onSystem({ type: 'online', value: true })
    const off = (): void => mascotDirector.onSystem({ type: 'online', value: false })
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    const unsub = window.hub.sessions.onEvent((e) => mascotDirector.onSession(e))
    return () => {
      window.clearInterval(id)
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      unsub()
    }
  }, [])
}
