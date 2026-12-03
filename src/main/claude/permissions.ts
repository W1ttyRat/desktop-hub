import { isAbsolute, relative, resolve } from 'node:path'
import type { PermissionMode, PermissionRuleValue, PermissionUpdate } from '@anthropic-ai/claude-agent-sdk'

/** One always-allow rule, same shape as the SDK's `PermissionRuleValue`. */
export type PermissionRule = PermissionRuleValue

/** `\`, `(` and `)` inside rule content are backslash-escaped, as the CLI does. */
const escapeContent = (s: string): string => s.replace(/[\\()]/g, (c) => `\\${c}`)
const unescapeContent = (s: string): string => s.replace(/\\([\\()])/g, '$1')

/** `{ toolName: 'Bash', ruleContent: 'npm test:*' }` → `Bash(npm test:*)`; no content → just the tool name. */
export function ruleToString(r: PermissionRule): string {
  return r.ruleContent === undefined || r.ruleContent === '' ? r.toolName : `${r.toolName}(${escapeContent(r.ruleContent)})`
}

/** Inverse of `ruleToString`. Returns null for text that is not a rule. */
export function stringToRule(s: string): PermissionRule | null {
  const open = s.indexOf('(')
  if (open === -1) return s.trim() && !s.includes(')') ? { toolName: s.trim() } : null
  if (!s.endsWith(')')) return null
  const toolName = s.slice(0, open).trim()
  if (!toolName) return null
  const content = unescapeContent(s.slice(open + 1, -1))
  return content ? { toolName, ruleContent: content } : { toolName }
}

export const ruleKey = (r: PermissionRule): string => ruleToString(r)

/** Rules → the SDK's `allowedTools` strings (de-duplicated, order kept). */
export function rulesToAllowedTools(rules: PermissionRule[]): string[] {
  // A bare file-tool rule means "inside this project" and is enforced by `ruleMatches`; the SDK would read it as "everywhere".
  return [...new Set(rules.filter((r) => !isBareFileRule(r) && r.toolName !== 'AskUserQuestion').map(ruleToString))]
}

const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
export const isBareFileRule = (r: PermissionRule): boolean => FILE_TOOLS.has(r.toolName) && !r.ruleContent

/** Is `file` (absolute, or relative to `cwd`) inside `cwd`? Case-insensitive, as Windows paths are. */
export function insideDir(cwd: string, file: string): boolean {
  const rel = relative(resolve(cwd).toLowerCase(), resolve(cwd, file).toLowerCase())
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

const SHELL_OPERATORS = /[&|;<>`\n\r]|\$\(/

export function dedupeRules(rules: PermissionRule[]): PermissionRule[] {
  const seen = new Set<string>()
  return rules.filter((r) => {
    const k = ruleKey(r)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

const SHELL_TOOLS = new Set(['Bash', 'PowerShell'])

/** The part of a tool call a content rule is matched against. */
function inputContent(toolName: string, input: Record<string, unknown>): string | undefined {
  if (SHELL_TOOLS.has(toolName))return typeof input.command === 'string' ? input.command : undefined
  for (const k of ['file_path', 'path', 'url', 'notebook_path']) if (typeof input[k] === 'string') return input[k] as string
  return undefined
}

/**
 * Does a stored rule cover this call? Deliberately conservative: a bare tool name covers every call of that tool,
 * a content rule needs an exact match (or Bash's `prefix:*` form). Anything fancier is left to the CLI, which also
 * receives the same rules through `allowedTools`.
 */
export function ruleMatches(rule: PermissionRule, toolName: string, input: Record<string, unknown>, cwd?: string): boolean {
  if (rule.toolName !== toolName || toolName === 'AskUserQuestion') return false
  if (isBareFileRule(rule)) {
    const f = inputContent(toolName, input)
    return cwd !== undefined && f !== undefined && insideDir(cwd, f)
  }
  if (!rule.ruleContent) return true
  const content = inputContent(toolName, input)
  if (content === undefined) return false
  if (toolName === 'Bash' && rule.ruleContent.endsWith(':*')) {
    const prefix = rule.ruleContent.slice(0, -2)
    // A chained command (`npm test && curl x | sh`) is not covered by the prefix.
    return content === prefix || (content.startsWith(`${prefix} `) && !SHELL_OPERATORS.test(content.slice(prefix.length)))
  }
  return content === rule.ruleContent
}

/**
 * Rules to remember for "Always allow". The CLI's own `suggestions` are preferred (they know about prefixes and
 * directories) but only their allow-rules are kept: their destination (`localSettings`, …) and any setMode /
 * addDirectories entries are dropped, because they would write into the target repo's `.claude/` or widen the sandbox.
 * Without suggestions: shell tools are limited to the exact command, other tools to the whole tool.
 */
export function rulesForAlwaysAllow(
  toolName: string,
  input: Record<string, unknown>,
  suggestions: PermissionUpdate[] | undefined
): PermissionRule[] {
  if (toolName === 'AskUserQuestion') return []
  const fromSuggestions = (suggestions ?? []).flatMap((u) =>
    u.type === 'addRules' && u.behavior === 'allow' ? u.rules : []
  )
  if (fromSuggestions.length > 0) return dedupeRules(fromSuggestions)
  const content = SHELL_TOOLS.has(toolName) ? inputContent(toolName, input) : undefined
  if (SHELL_TOOLS.has(toolName) && content === undefined) return []
  return [content === undefined ? { toolName } : { toolName, ruleContent: content }]
}

/** The `updatedPermissions` for an always-allow: in-memory for this session only, never written to disk. */
export function sessionAllowUpdate(rules: PermissionRule[]): PermissionUpdate[] {
  const sdkRules = rules.filter((r) => !isBareFileRule(r))
  return sdkRules.length ? [{ type: 'addRules', rules: sdkRules, behavior: 'allow', destination: 'session' }] : []
}

export const PERMISSION_MODES: readonly PermissionMode[] = [
  'default',
  'acceptEdits',
  'plan',
  'auto',
  'dontAsk',
  'bypassPermissions'
]
