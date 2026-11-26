/** Phase 62: the break card inside the app, on every page. */
import { useSyncExternalStore } from 'react'
import { BreakCard } from './BreakCard'
import { mascotDirector } from './director'

export function HudBreakCard(): React.JSX.Element {
  const state = useSyncExternalStore(mascotDirector.subscribeBreak, mascotDirector.getBreakState)
  return <BreakCard className="hud" state={state} onAction={(a) => mascotDirector.breakAction(a)} />
}
