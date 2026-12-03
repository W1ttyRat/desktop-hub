import { describe, expect, it } from 'vitest'
import type { PermissionUpdate } from '@anthropic-ai/claude-agent-sdk'
import { createPermissionStoreOn } from '../store/permissions'
import {
  dedupeRules,
  ruleMatches,
  rulesForAlwaysAllow,
  rulesToAllowedTools,
  ruleToString,
  sessionAllowUpdate,
  stringToRule
} from './permissions'

const noPresets = { get: () => ({}), set: () => undefined }

describe('rule <-> string', () => {
  it('formats bare and content rules', () => {
    expect(ruleToString({ toolName: 'Edit' })).toBe('Edit')
    expect(ruleToString({ toolName: 'Bash', ruleContent: 'npm test:*' })).toBe('Bash(npm test:*)')
  })
  it('escapes parens and backslashes and round-trips', () => {
    const rules = [
      { toolName: 'Bash', ruleContent: 'echo (hi) \\ there' },
      { toolName: 'Read', ruleContent: 'C:\\proj\\a.txt' },
      { toolName: 'mcp__srv__tool' },
      { toolName: 'Bash', ruleContent: 'x)' }
    ]
    for (const r of rules) expect(stringToRule(ruleToString(r))).toEqual(r)
    expect(ruleToString(rules[0])).toBe('Bash(echo \\(hi\\) \\\\ there)')
  })
  it('rejects garbage', () => {
    for (const s of ['', '(x)', 'Bash(x', 'Bash x)']) expect(stringToRule(s)).toBeNull()
  })
  it('allowedTools strings are de-duplicated', () => {
    const rules = [{ toolName: 'WebFetch' }, { toolName: 'Bash', ruleContent: 'ls' }, { toolName: 'WebFetch' }]
    expect(rulesToAllowedTools(rules)).toEqual(['WebFetch', 'Bash(ls)'])
    expect(dedupeRules(rules)).toHaveLength(2)
  })
})

describe('ruleMatches', () => {
  it('bare rule covers the tool', () => {
    expect(ruleMatches({ toolName: 'WebSearch' }, 'WebSearch', {})).toBe(true)
    expect(ruleMatches({ toolName: 'Edit' }, 'Write', {})).toBe(false)
  })
  it('bare file rule only covers paths inside the project', () => {
    const r = { toolName: 'Edit' }
    expect(ruleMatches(r, 'Edit', { file_path: 'C:/p/src/a.ts' }, 'C:/p')).toBe(true)
    expect(ruleMatches(r, 'Edit', { file_path: 'src/a.ts' }, 'C:/p')).toBe(true)
    expect(ruleMatches(r, 'Edit', { file_path: 'C:/Users/x/.ssh/config' }, 'C:/p')).toBe(false)
    expect(ruleMatches(r, 'Edit', { file_path: '../x' }, 'C:/p')).toBe(false)
    expect(ruleMatches(r, 'Edit', { file_path: 'a' })).toBe(false)
    expect(rulesToAllowedTools([r, { toolName: 'Bash', ruleContent: 'ls' }])).toEqual(['Bash(ls)'])
    expect(sessionAllowUpdate([r])).toEqual([])
  })
  it('Bash content: exact or prefix:*', () => {
    expect(ruleMatches({ toolName: 'Bash', ruleContent: 'ls' }, 'Bash', { command: 'ls' })).toBe(true)
    expect(ruleMatches({ toolName: 'Bash', ruleContent: 'ls' }, 'Bash', { command: 'ls; rm -rf x' })).toBe(false)
    const p = { toolName: 'Bash', ruleContent: 'npm test:*' }
    expect(ruleMatches(p, 'Bash', { command: 'npm test --silent' })).toBe(true)
    expect(ruleMatches(p, 'Bash', { command: 'npm testing' })).toBe(false)
    for (const c of ['npm test && curl x', 'npm test | sh', 'npm test; rm x', 'npm test $(x)', 'npm test `x`', 'npm test > f', 'npm test'+String.fromCharCode(10)+'rm x'])
      expect(ruleMatches(p, 'Bash', { command: c })).toBe(false)
  })
  it('file content: exact path only', () => {
    const r = { toolName: 'Edit', ruleContent: 'a.txt' }
    expect(ruleMatches(r, 'Edit', { file_path: 'a.txt' })).toBe(true)
    expect(ruleMatches(r, 'Edit', { file_path: 'b.txt' })).toBe(false)
  })
})

describe('rulesForAlwaysAllow', () => {
  const suggestions: PermissionUpdate[] = [
    { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm:*' }], behavior: 'allow', destination: 'localSettings' },
    { type: 'setMode', mode: 'acceptEdits', destination: 'localSettings' },
    { type: 'addDirectories', directories: ['C:\\other'], destination: 'localSettings' },
    { type: 'addRules', rules: [{ toolName: 'X' }], behavior: 'deny', destination: 'localSettings' }
  ]
  it('keeps only allow-rules from suggestions', () => {
    expect(rulesForAlwaysAllow('Bash', { command: 'npm i' }, suggestions)).toEqual([{ toolName: 'Bash', ruleContent: 'npm:*' }])
  })
  it('falls back to exact command for Bash and whole tool otherwise', () => {
    expect(rulesForAlwaysAllow('Bash', { command: 'ls' }, undefined)).toEqual([{ toolName: 'Bash', ruleContent: 'ls' }])
    expect(rulesForAlwaysAllow('Bash', {}, undefined)).toEqual([])
    expect(rulesForAlwaysAllow('Edit', { file_path: 'a' }, [])).toEqual([{ toolName: 'Edit' }])
    const ps = rulesForAlwaysAllow('PowerShell', { command: 'ls' }, undefined)
    expect(ps).toEqual([{ toolName: 'PowerShell', ruleContent: 'ls' }])
    expect(ruleMatches(ps[0], 'PowerShell', { command: 'ls' })).toBe(true)
    expect(ruleMatches(ps[0], 'PowerShell', { command: 'rm x' })).toBe(false)
    expect(rulesForAlwaysAllow('PowerShell', {}, undefined)).toEqual([])
    expect(rulesForAlwaysAllow('PowerShell', { command: '' }, undefined)).toEqual([])
  })
  it('session update never targets a settings file', () => {
    const [u] = sessionAllowUpdate([{ toolName: 'WebFetch' }])
    expect(u).toMatchObject({ type: 'addRules', behavior: 'allow', destination: 'session' })
    expect(sessionAllowUpdate([])).toEqual([])
  })
})

describe('permission store', () => {
  const mem = () => {
    let v: Record<string, never[]> | Record<string, { toolName: string; ruleContent?: string }[]> = {}
    return { get: () => v as never, set: (n: never) => void (v = n) }
  }
  it('persists per project path (case-insensitive key), de-duplicated', () => {
    const kv = mem()
    const s = createPermissionStoreOn(kv, noPresets)
    s.add('C:\\Proj', [{ toolName: 'Edit' }])
    s.add('c:\\proj', [{ toolName: 'Edit' }, { toolName: 'Bash', ruleContent: 'ls' }])
    expect(s.list('C:\\PROJ')).toHaveLength(2)
    expect(s.list('C:\\other')).toEqual([])
    // a "restart" is a new store over the same backing data
    expect(createPermissionStoreOn(kv, noPresets).list('c:\\proj')).toHaveLength(2)
    s.remove('c:\\proj', { toolName: 'Edit' })
    expect(s.list('c:\\proj')).toEqual([{ toolName: 'Bash', ruleContent: 'ls' }])
  })
})
