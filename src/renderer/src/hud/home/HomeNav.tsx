import { HOME_SECTIONS, shownSections, type HomeSection } from '@shared/ui/shell'
import { useShell } from '../shell/shellStore'

export type { HomeSection }

const STORAGE_KEY = 'hub.homeSection'

export function loadHomeSection(): HomeSection {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return HOME_SECTIONS.includes(v as HomeSection) ? (v as HomeSection) : 'projects'
  } catch {
    return 'projects'
  }
}

export function saveHomeSection(s: HomeSection): void {
  try {
    localStorage.setItem(STORAGE_KEY, s)
  } catch {
    /* ignore */
  }
}

/** 24x24 line icons, stroke = currentColor so they follow the theme. */
const P: Record<HomeSection, React.JSX.Element> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="11" height="8" rx="1.5" />
      <rect x="17" y="3" width="4" height="8" rx="1.5" />
      <rect x="3" y="14" width="4" height="7" rx="1.5" />
      <rect x="10" y="14" width="11" height="7" rx="1.5" />
    </>
  ),
  projects: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  scratch: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  prompt: (
    <>
      <path d="M4 5h16v11H9l-5 4z" />
      <path d="M8 9.5l2.5 2L8 13.5M12.5 13.5H16" />
    </>
  ),
  alerts: (
    <>
      <path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 004 0" />
    </>
  ),
  report: (
    <>
      <path d="M6 3.5h9l3 3V20.5H6z" />
      <path d="M9 11h6M9 14.5h6M9 7.5h3" />
    </>
  ),
  usage: (
    <>
      <path d="M4 20h16" />
      <path d="M6.5 20v-6M11 20V8M15.5 20v-9M20 20V4" />
    </>
  ),
  stats: (
    <>
      <path d="M4 20h16" />
      <path d="M5 16l4-5 3.5 3L19 6" />
      <circle cx="19" cy="6" r="1.2" />
    </>
  ),
  routines: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  mascot: (
    <>
      <circle cx="12" cy="11" r="7" />
      <path d="M8.5 11.5h.01M15.5 11.5h.01M10 14.5q2 1.5 4 0" />
      <path d="M12 4c-1-2 1.5-3 2.5-1.5" />
    </>
  ),
  games: (
    <>
      <path d="M8 8h8a5 5 0 015 5.5c0 4-2.500 5-4 3.500L15 15H9l-2 2c-1.500 1.500-4 .500-4-3.500A5 5 0 018 8z" />
      <path d="M7.500 11.500h3M9 10v3M15.500 11h.01M17 12.500h.01" />
    </>
  ),
  appearance: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v18a9 9 0 000-18z" fill="currentColor" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
    </>
  )
}

export const SECTION_LABELS: Record<HomeSection, string> = {
  projects: 'Projects',
  dashboard: 'Dashboard',
  scratch: 'Scratch',
  prompt: 'Quick prompt',
  alerts: 'Alerts',
  report: 'Attention report',
  usage: 'Usage',
  stats: 'Statistics',
  routines: 'Routines',
  mascot: 'Mascot',
  games: 'Games',
  appearance: 'Appearance',
  settings: 'Settings'
}

/** Vertical icon rail beside Home (order, visibility and side are set under Appearance). Labels show on hover/focus (tooltip) and as the page title. */
export function HomeNav({ active, onSelect }: { active: HomeSection; onSelect: (s: HomeSection) => void }): React.JSX.Element {
  const { nav, sides } = useShell()
  const items = shownSections(nav).map((id) => ({ id, label: SECTION_LABELS[id] }))
  return (
    <nav className={`home-nav ${sides.nav}`} aria-label="Home sections">
      {items.map((i) => (
        <button
          key={i.id}
          className={`home-nav-btn${active === i.id ? ' active' : ''}`}
          aria-label={i.label}
          aria-current={active === i.id ? 'page' : undefined}
          data-label={i.label}
          onClick={() => onSelect(i.id)}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {P[i.id]}
          </svg>
        </button>
      ))}
    </nav>
  )
}
