/** Phase 62: the break card inside the app, on every page. */
import { useSyncExternalStore } from 'react'
import { BreakCard } from './BreakCard'
import { mascotDirector } from './director'

export function HudBreakCard(): React.JSX.Element {
  const state = useSyncExternalStore(mascotDirector.breaks.subscribe, mascotDirector.breaks.getState)
  return <BreakCard className="hud" state={state} onAction={(a) => mascotDirector.breaks.action(a)} />
}
