/** Terminal drawer of a session view: the project's shell, the same pty as on the project page. */
import { useState } from 'react'
import { termId } from '@shared/tools/terminal'
import { TerminalPane } from './TerminalPane'
import { attachPty } from './attachPty'
import { Splitter } from '../shell/Splitter'

/** Window event that toggles the drawer of the visible chat (keyboard shortcut, command palette). */
export const TOGGLE_TERMINAL_EVENT = 'hub:toggle-terminal'

export function ChatTerminal({ path, autoFocus }: { path: string; autoFocus: boolean }): React.JSX.Element {
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="chat-term">
      <Splitter size="chatTerm" axis="y" grow={-1} label="Terminal drawer height" />
      {error && <p className="error">{error}</p>}
      <div className="term-area">
        <TerminalPane
          key={path}
          termId={termId(path, null)}
          interactive
          autoFocus={autoFocus}
          onReady={(cols, rows) =>
            attachPty(path, null, cols, rows).catch((e: unknown) => {
              setError(e instanceof Error ? e.message : String(e))
              return null
            })
          }
        />
      </div>
    </div>
  )
}
