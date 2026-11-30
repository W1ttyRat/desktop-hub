import { useEffect, useState } from 'react'
import { moveSettings } from '../../mascot/roamSettings'
import { resolveMotion, type Motion } from './motion'

/** Fired by the Mascot panel when the calm switch changes. */
export const CALM_EVENT = 'hub:calm-changed'

const reducedQuery = (): MediaQueryList | null => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)')
  } catch {
    return null
  }
}

/** Keeps `<html data-motion="calm|full">` current: the mascot calm setting or the OS reduced-motion preference force `calm`. */
export function useMotion(): Motion {
  const read = (): Motion => resolveMotion({ calmSetting: moveSettings.calm, reducedMotion: reducedQuery()?.matches ?? false })
  const [motion, setMotion] = useState<Motion>(read)
  useEffect(() => {
    const apply = (): void => setMotion(read())
    const q = reducedQuery()
    q?.addEventListener('change', apply)
    window.addEventListener(CALM_EVENT, apply)
    return () => {
      q?.removeEventListener('change', apply)
      window.removeEventListener(CALM_EVENT, apply)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    document.documentElement.dataset.motion = motion
  }, [motion])
  return motion
}
