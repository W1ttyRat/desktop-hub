export type PaletteChip = 'project' | 'session' | 'command'

/** Type chip of a palette result: projects and sessions are their own types, everything else is a command. */
export function paletteChip(group: string): PaletteChip {
  if (group === 'Project') return 'project'
  if (group === 'Session') return 'session'
  return 'command'
}
