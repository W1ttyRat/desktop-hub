// Tests for the permission presets.
import { describe, expect, it } from 'vitest'
import { isCustom, isPresetId, presetDenies, PRESET_IDS, PRESETS } from './permissionPresets'

describe('permission presets', () => {
  it('maps each preset to its mode', () => {
    expect(PRESET_IDS.map((p) => PRESETS[p].mode)).toEqual(['plan', 'default', 'acceptEdits', 'bypassPermissions'])
  })

  it('only lockdown denies edits, commands and unknown tools', () => {
    for (const tool of ['Edit', 'Write', 'Bash', 'PowerShell', 'ExitPlanMode', 'Task', 'mcp__x__y']) {
      expect(presetDenies('lockdown', false, tool)).toBe(true)
      for (const p of ['guarded', 'trusted', 'full'] as const) expect(presetDenies(p, false, tool)).toBe(false)
    }
    for (const tool of ['Read', 'ToolSearch', 'TaskUpdate', 'LSP']) expect(presetDenies('lockdown', false, tool)).toBe(false)
    expect(presetDenies('lockdown', true, 'Edit')).toBe(false)
  })

  it('is custom when the mode differs or a rule was added', () => {
    expect(isCustom('guarded', 'default', false, false)).toBe(false)
    expect(isCustom('guarded', 'acceptEdits', false, true)).toBe(true)
    expect(isCustom('trusted', 'acceptEdits', true, false)).toBe(true)
  })

  it('keeps showing lockdown while its deny rules are enforced', () => {
    expect(isCustom('lockdown', 'plan', true, false)).toBe(false)
    expect(isCustom('lockdown', 'default', false, false)).toBe(false)
    expect(isCustom('lockdown', 'default', false, true)).toBe(true)
  })

  it('rejects unknown ids', () => {
    expect(isPresetId('full')).toBe(true)
    expect(isPresetId('custom')).toBe(false)
  })
})
