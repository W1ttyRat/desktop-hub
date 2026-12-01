// Taskbar button signals for the HUD window: status overlay dot, indeterminate progress bar and flashing.
import type { NativeImage } from 'electron'
import { summarize, summaryLine, type Task } from '@shared/notifications/tasks'
import { badgeColor, type Rgb } from './badge'

/** The part of BrowserWindow used here. */
export interface TaskbarWindow {
  isDestroyed(): boolean
  isVisible(): boolean
  isFocused(): boolean
  setOverlayIcon(overlay: NativeImage | null, description: string): void
  setProgressBar(progress: number, options?: { mode: 'indeterminate' }): void
  flashFrame(flag: boolean): void
  on(event: 'show' | 'focus', listener: () => void): unknown
}

export interface TaskbarSignals {
  /** Overlay and progress bar follow the task list. */
  update(tasks: Task[]): void
  /** Flash the button for a hub session that waits or has ended, unless the window is focused. */
  flash(task: Task): void
}

const SHOW_REAPPLY_MS = 500

export function createTaskbarSignals(
  win: TaskbarWindow,
  overlayIcon: (color: Rgb) => NativeImage,
  flashEnabled: () => boolean
): TaskbarSignals {
  let tasks: Task[] = []

  const apply = (): void => {
    if (win.isDestroyed()) return
    const summary = summarize(tasks)
    const color = badgeColor(summary)
    win.setOverlayIcon(color ? overlayIcon(color) : null, color ? summaryLine(summary) : '')
    // Sessions only: a long-running script (dev server) would keep the bar moving all day.
    if (tasks.some((t) => t.kind === 'session' && t.state === 'running')) win.setProgressBar(2, { mode: 'indeterminate' })
    else win.setProgressBar(-1)
  }

  // Windows drops the overlay and progress bar with the button when the window is hidden to the tray.
  // The new button appears a moment after 'show', so apply once more after a short delay.
  win.on('show', () => {
    apply()
    setTimeout(apply, SHOW_REAPPLY_MS)
  })
  win.on('focus', () => win.flashFrame(false))

  return {
    update(next) {
      tasks = next
      apply()
    },
    flash(task) {
      // Outside sessions are left to their own app; a hidden window has no taskbar button.
      if (task.kind !== 'session' || task.outside || !flashEnabled()) return
      if (win.isDestroyed() || !win.isVisible() || win.isFocused()) return
      win.flashFrame(true)
    }
  }
}
