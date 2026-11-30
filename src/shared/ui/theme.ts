import { THEMES, type ThemeId } from '../ipc'

/** Theme ids used before phase 38, mapped to the nearest new one. */
export const LEGACY_THEME_IDS = ['violet-mint', 'amber-ice', 'crimson-white'] as const

const LEGACY_MAP: Record<(typeof LEGACY_THEME_IDS)[number], ThemeId> = {
  'violet-mint': 'steel-amber',
  'amber-ice': 'oxide-bone',
  'crimson-white': 'phosphor-lime'
}

export const DEFAULT_THEME: ThemeId = 'steel-amber'

/** Any stored value to a valid theme id: new ids pass, old ids migrate, anything else gets the default. */
export function migrateThemeId(value: unknown): ThemeId {
  if (typeof value !== 'string') return DEFAULT_THEME
  if ((THEMES as readonly string[]).includes(value)) return value as ThemeId
  return (LEGACY_MAP as Record<string, ThemeId | undefined>)[value] ?? DEFAULT_THEME
}
