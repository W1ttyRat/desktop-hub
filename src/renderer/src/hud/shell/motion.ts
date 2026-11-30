/** Motion level and boot-sequence rules (phase 38c). Pure; the hook that applies them lives in `useMotion.ts`. */

export type Motion = 'calm' | 'full'

/** `calm` when the user asked for it (mascot calm setting) or the OS asks for reduced motion. */
export function resolveMotion(o: { calmSetting: boolean; reducedMotion: boolean }): Motion {
  return o.calmSetting || o.reducedMotion ? 'calm' : 'full'
}

/** Boot plays once per window open: not on the tray `--startup` launch, not with calm motion, not twice. */
export function shouldBoot(o: { startup: boolean; motion: Motion; played: boolean }): boolean {
  return !o.startup && o.motion === 'full' && !o.played
}

/** The sequence in ms at reveal speed 1: grid, edges, content, "Link established". */
export const BOOT_STEPS = { grid: 0, edges: 300, content: 600, link: 900, end: 1250 } as const

/** Theme `--reveal` multiplier from the computed style (anything unusable counts as 1), kept to a sane range. */
export function revealFactor(raw: string): number {
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) && n > 0 ? Math.min(2, Math.max(0.4, n)) : 1
}

export const bootDuration = (reveal: number): number => Math.round(BOOT_STEPS.end * reveal)
