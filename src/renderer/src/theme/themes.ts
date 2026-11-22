import type { ThemeId } from '@shared/ipc'

export const THEME_LABELS: Record<ThemeId, string> = {
  'violet-mint': 'Violet / Mint',
  'amber-ice': 'Amber / Ice',
  'crimson-white': 'Crimson / White'
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme
}
