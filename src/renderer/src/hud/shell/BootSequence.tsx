import { useEffect } from 'react'
import { bootDuration, revealFactor } from './motion'

/**
 * Boot overlay (phase 38c, ~0.9 s): grid draws in (CSS on `.hud.booting .hud-grid`), panel edges trace themselves,
 * content fades in under a scan line, then "Link established" lights the signal edge. Only opacity/transform/clip-path
 * animate; the overlay never takes pointer events. `onDone` removes it (and the `booting` class).
 */
export function BootSequence({ onDone }: { onDone: () => void }): React.JSX.Element {
  useEffect(() => {
    const reveal = revealFactor(getComputedStyle(document.documentElement).getPropertyValue('--reveal'))
    const timer = setTimeout(onDone, bootDuration(reveal))
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="boot" aria-hidden data-testid="boot">
      <div className="boot-trace" />
      <div className="boot-scan" />
      <div className="boot-edge" />
      <div className="boot-link">Link established</div>
    </div>
  )
}
