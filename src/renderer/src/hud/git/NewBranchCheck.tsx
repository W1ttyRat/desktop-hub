// Phase 69: the "New branch" checkbox next to "New session"; hidden where a worktree is not possible.
import { useEffect, useState } from 'react'

export interface NewBranchChoice {
  available: boolean
  /** What to send when opening: undefined = let the saved default decide. */
  value: boolean | undefined
  byDefault: boolean
  set: (on: boolean) => void
  setDefault: (on: boolean) => void
}

/** `active` re-reads the state each time it turns on (the sessions popover opening). */
export function useNewBranch(path: string, active: boolean): NewBranchChoice {
  const [state, setState] = useState({ available: false, byDefault: false })
  const [picked, setPicked] = useState<boolean | null>(null)

  useEffect(() => {
    setPicked(null)
    setState({ available: false, byDefault: false })
    if (!active) return
    let live = true
    void window.hub.worktrees
      .info(path)
      .then((i) => live && setState({ available: i.available, byDefault: i.byDefault }))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [path, active])

  return {
    available: state.available,
    byDefault: state.byDefault,
    value: state.available ? (picked ?? state.byDefault) : undefined,
    set: setPicked,
    setDefault: (on) => {
      setState((s) => ({ ...s, byDefault: on }))
      setPicked(null)
      void window.hub.worktrees.setDefault(on)
    }
  }
}

export function NewBranchCheck({ choice, showDefault }: { choice: NewBranchChoice; showDefault?: boolean }): React.JSX.Element | null {
  if (!choice.available) return null
  return (
    <>
      <label className="check-inline" title="The session works on a new branch in its own folder (git worktree)">
        <input type="checkbox" data-testid="new-branch" checked={choice.value === true} onChange={(e) => choice.set(e.target.checked)} />
        New branch
      </label>
      {showDefault && (
        <label className="check-inline dim" title="Also applies to sessions started elsewhere in the hub">
          <input type="checkbox" data-testid="new-branch-default" checked={choice.byDefault} onChange={(e) => choice.setDefault(e.target.checked)} />
          On by default
        </label>
      )}
    </>
  )
}
