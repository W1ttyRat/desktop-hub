/** Connects a terminal pane to its main-owned pty; shared by the project page and the session drawer. */
import { termId } from '@shared/tools/terminal'

/**
 * Returns the output to repaint. The project shell is re-attached, or started if it is not running.
 * A saved command is only looked up: it starts from its Run button.
 */
export async function attachPty(path: string, commandId: string | null, cols: number, rows: number): Promise<string | null> {
  if (commandId !== null) return (await window.hub.terminal.peek(termId(path, commandId)))?.replay ?? null
  return (await window.hub.terminal.open(path, null, cols, rows)).replay
}
