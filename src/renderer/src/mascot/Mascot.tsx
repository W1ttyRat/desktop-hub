import type { MascotController } from './MascotController'
import { CanvasMascot } from './CanvasMascot'
import { RiveMascot } from './RiveMascot'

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
export function Mascot(props: { controller?: MascotController; size?: number; pet?: boolean; renderer?: MascotRenderer; fps?: number }): React.JSX.Element {
  const { renderer = loadMascotRenderer(), fps, ...rest } = props
  return renderer === 'rive' ? <RiveMascot {...rest} /> : <CanvasMascot {...rest} fps={fps} />
}
