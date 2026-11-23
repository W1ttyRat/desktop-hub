/**
 * Registry of user-visible features and whether they call Claude (SDK / API). In dev builds the HUD colors the
 * labels of `usesClaude` features and adds a small "Claude" tag so it is obvious what spends tokens.
 * Audit (phase 26): routines, attention report and every report source are local-only (git, files, Windows APIs).
 */
export type FeatureId =
  | 'sessions'
  | 'persona-fresh'
  | 'commit-message'
  | 'quick-prompt'
  | 'notes-to-claude'
  | 'connection-test'
  | 'routines'
  | 'report'
  | 'usage'
  | 'browser'
  | 'praise'
  | 'break-reminder'

export const FEATURES: Record<FeatureId, { label: string; usesClaude: boolean }> = {
  sessions: { label: 'Claude sessions', usesClaude: true },
  'persona-fresh': { label: 'Fresh mascot lines from Claude', usesClaude: true },
  'commit-message': { label: 'Write commit message with Claude', usesClaude: true },
  'quick-prompt': { label: 'Quick prompt', usesClaude: true },
  'notes-to-claude': { label: 'Notes and todos → Claude session', usesClaude: true },
  'connection-test': { label: 'Test connection', usesClaude: true },
  routines: { label: 'Routines', usesClaude: false },
  report: { label: 'Attention report', usesClaude: false },
  usage: { label: 'Usage', usesClaude: false },
  browser: { label: 'Browser', usesClaude: false },
  praise: { label: 'Praise', usesClaude: false },
  'break-reminder': { label: 'Break reminders', usesClaude: false }
}

export const claudeFeatures = (): FeatureId[] => (Object.keys(FEATURES) as FeatureId[]).filter((k) => FEATURES[k].usesClaude)
export const usesClaude = (id: FeatureId): boolean => FEATURES[id].usesClaude
