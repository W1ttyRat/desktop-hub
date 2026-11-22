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
    const rules = [{ toolName: 'Edit' }, { toolName: 'Bash', ruleContent: 'ls' }, { toolName: 'Edit' }]
    expect(rulesToAllowedTools(rules)).toEqual(['Edit', 'Bash(ls)'])
    expect(dedupeRules(rules)).toHaveLength(2)
  })
})

describe('ruleMatches', () => {
  it('bare rule covers the tool', () => {
    expect(ruleMatches({ toolName: 'Edit' }, 'Edit', { file_path: 'a' })).toBe(true)
    expect(ruleMatches({ toolName: 'Edit' }, 'Write', {})).toBe(false)
  })
  it('Bash content: exact or prefix:*', () => {
    expect(ruleMatches({ toolName: 'Bash', ruleContent: 'ls' }, 'Bash', { command: 'ls' })).toBe(true)
    expect(ruleMatches({ toolName: 'Bash', ruleContent: 'ls' }, 'Bash', { command: 'ls; rm -rf x' })).toBe(false)
    const p = { toolName: 'Bash', ruleContent: 'npm test:*' }
    expect(ruleMatches(p, 'Bash', { command: 'npm test --silent' })).toBe(true)
    expect(ruleMatches(p, 'Bash', { command: 'npm testing' })).toBe(false)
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
  })
  it('session update never targets a settings file', () => {
    const [u] = sessionAllowUpdate([{ toolName: 'Edit' }])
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
    const s = createPermissionStoreOn(kv)
    s.add('C:\\Proj', [{ toolName: 'Edit' }])
    s.add('c:\\proj', [{ toolName: 'Edit' }, { toolName: 'Bash', ruleContent: 'ls' }])
    expect(s.list('C:\\PROJ')).toHaveLength(2)
    expect(s.list('C:\\other')).toEqual([])
    // a "restart" is a new store over the same backing data
    expect(createPermissionStoreOn(kv).list('c:\\proj')).toHaveLength(2)
    s.remove('c:\\proj', { toolName: 'Edit' })
    expect(s.list('c:\\proj')).toEqual([{ toolName: 'Bash', ruleContent: 'ls' }])
  })
})
