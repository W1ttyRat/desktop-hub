import type { ThemeId } from '@shared/ipc'
import { applyAppearance } from './appearance'

export const THEME_LABELS: Record<ThemeId, string> = {
  'steel-amber': 'Steel / Amber',
  'oxide-bone': 'Oxide / Bone',
  'phosphor-lime': 'Phosphor / Lime'
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme
  applyAppearance()
}
