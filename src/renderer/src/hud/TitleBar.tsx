import { THEMES, type ThemeId } from '@shared/ipc'
import { THEME_LABELS } from '../theme/themes'
import { TasksButton } from './TasksDrawer'

interface Props {
  theme: ThemeId | null
  onTheme: (t: ThemeId) => void
  tasksOpen?: boolean
  onToggleTasks?: () => void
}

export function TitleBar({ theme, onTheme, tasksOpen = false, onToggleTasks }: Props): React.JSX.Element {
  return (
    <header className="titlebar">
      <div className="brand">
        <span className="brand-mark" aria-hidden>
          ◆
        </span>
        DESKTOP<span className="brand-accent">HUB</span>
        <span className="brand-sub">powered by Claude</span>
      </div>
      <div className="titlebar-actions">
        {onToggleTasks && <TasksButton open={tasksOpen} onToggle={onToggleTasks} />}
        <div className="theme-switcher" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={theme === t}
              title={THEME_LABELS[t]}
              className={`swatch swatch-${t}${theme === t ? ' active' : ''}`}
              onClick={() => onTheme(t)}
            />
          ))}
        </div>
        <button className="win-btn" title="Minimize" onClick={() => window.hub.window.minimize()}>
          ─
        </button>
        <button className="win-btn" title="Maximize" onClick={() => window.hub.window.toggleMaximize()}>
          ▢
        </button>
        <button className="win-btn close" title="Hide to tray" onClick={() => window.hub.window.close()}>
          ✕
        </button>
      </div>
    </header>
  )
}
