import type { MascotController } from './MascotController'
import { CanvasMascot } from './CanvasMascot'
import { RiveMascot } from './RiveMascot'
import type { MascotPlace } from '@shared/rig'
import type { ZapSource } from './zapPaint'
import { useSyncExternalStore } from 'react'
import { getCharacter, subscribeCharacter } from './characters'

export const MASCOT_RENDERER_KEY = 'hub.mascotRenderer'
export type MascotRenderer = 'canvas' | 'rive'

export function loadMascotRenderer(): MascotRenderer {
  try {
    return localStorage.getItem(MASCOT_RENDERER_KEY) === 'rive' ? 'rive' : 'canvas'
  } catch {
    return 'canvas'
  }
}

export function saveMascotRenderer(r: MascotRenderer): void {
  try {
    localStorage.setItem(MASCOT_RENDERER_KEY, r)
  } catch {
    /* ignore */
  }
}

/** The mascot in whichever renderer is chosen; both read the same MascotController. */
export function Mascot(props: { controller?: MascotController; size?: number; place?: MascotPlace; pet?: boolean; renderer?: MascotRenderer; fps?: number; zap?: ZapSource }): React.JSX.Element {
  const { renderer = loadMascotRenderer(), fps, place, zap, ...rest } = props
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  // The AI-drawn characters are canvas pictures; only the classic Shard can still use the Rive renderer.
  // The Rive Wisp is a square bust (unchanged in phase 29), so it keeps its old square sizes.
  if (renderer === 'rive' && character === 'classic') return <RiveMascot {...rest} size={rest.size ?? (place === 'pet' ? 200 : 260)} />
  return <CanvasMascot {...rest} place={place} fps={fps} zap={zap} />
}
