// Named permission presets: each is a permission mode plus, for Lockdown, a tool allow-list.
import type { PermissionModeId } from '../ipc/sessions'

export const PRESET_IDS = ['lockdown', 'guarded', 'trusted', 'full'] as const
export type PresetId = (typeof PRESET_IDS)[number]
export const DEFAULT_PRESET: PresetId = 'guarded'

export const isPresetId = (v: unknown): v is PresetId => PRESET_IDS.includes(v as PresetId)

interface Preset {
  label: string
  hint: string
  mode: PermissionModeId
  /** Set: every other tool is denied, whatever the mode or any allow rule says. */
  onlyTools?: readonly string[]
}

/** No shell, edit, MCP, subagent or ExitPlanMode: anything not listed here is denied. */
const READ_ONLY_TOOLS = [
  'Read', 'Glob', 'Grep', 'LSP', 'WebSearch', 'WebFetch', 'AskUserQuestion', 'ToolSearch',
  'TodoWrite', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskUpdate'
]

export const PRESETS: Record<PresetId, Preset> = {
  lockdown: { label: 'Lockdown', hint: 'Plan mode, read-only tools', mode: 'plan', onlyTools: READ_ONLY_TOOLS },
  guarded: { label: 'Guarded', hint: 'Asks before edits and commands, unless always allowed', mode: 'default' },
  trusted: { label: 'Trusted', hint: 'Accepts edits, asks before commands unless always allowed', mode: 'acceptEdits' },
  full: { label: 'Full', hint: 'Bypass: runs every tool without asking', mode: 'bypassPermissions' }
}

export const FULL_WARNING = 'Full access bypasses permissions: Claude can run any tool without asking. Continue?'

/**
 * Is a tool call denied? The preset's deny rules hold until the user picks another mode by hand
 * (`overridden`); a mode change made by the CLI itself never lifts them.
 */
export function presetDenies(preset: PresetId, overridden: boolean, toolName: string): boolean {
  const only = PRESETS[preset].onlyTools
  return !overridden && only !== undefined && !only.includes(toolName)
}

/**
 * "Custom": the mode no longer matches the preset, or an always-allow rule was added in this session. Never while
 * the preset's deny rules are enforced, so the preset's name stays visible.
 */
export function isCustom(preset: PresetId, mode: PermissionModeId, addedRule: boolean, overridden: boolean): boolean {
  if (PRESETS[preset].onlyTools && !overridden) return false
  return addedRule || mode !== PRESETS[preset].mode
}
