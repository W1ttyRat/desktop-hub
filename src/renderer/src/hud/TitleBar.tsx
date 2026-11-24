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
        <svg className="brand-mark" width="18" height="18" viewBox="0 0 18 18" aria-hidden>
          <path d="M5 1h8l4 4v8l-4 4H5l-4-4V5z" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6 9h6M9 6v6" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <span>
          Desktop<span className="brand-accent">Hub</span>
        </span>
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
              aria-label={THEME_LABELS[t]}
              title={THEME_LABELS[t]}
              className={`swatch swatch-${t}${theme === t ? ' active' : ''}`}
              onClick={() => onTheme(t)}
            />
          ))}
        </div>
        <button className="win-btn" title="Minimize" aria-label="Minimize" onClick={() => window.hub.window.minimize()}>
          <svg viewBox="0 0 14 14" aria-hidden>
            <path d="M2 7h10" />
          </svg>
        </button>
        <button className="win-btn" title="Maximize" aria-label="Maximize" onClick={() => window.hub.window.toggleMaximize()}>
          <svg viewBox="0 0 14 14" aria-hidden>
            <rect x="2.5" y="2.5" width="9" height="9" />
          </svg>
        </button>
        <button className="win-btn close" title="Hide to tray" aria-label="Hide to tray" onClick={() => window.hub.window.close()}>
          <svg viewBox="0 0 14 14" aria-hidden>
            <path d="M2.5 2.5l9 9M11.5 2.5l-9 9" />
          </svg>
        </button>
      </div>
    </header>
  )
}
