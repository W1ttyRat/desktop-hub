/** A one-line readout of a tool call: what it touches and how many lines it adds or removes. */
export interface ToolReadout {
  target: string
  added: number
  removed: number
}

const TARGET_KEYS = ['file_path', 'notebook_path', 'path', 'command', 'pattern', 'url', 'query', 'description'] as const
const MAX_TARGET = 90

const lines = (s: unknown): number => (typeof s === 'string' && s.length > 0 ? s.split('\n').length : 0)

function clip(s: string): string {
  const one = s.split('\n')[0].trim()
  return one.length > MAX_TARGET ? `${one.slice(0, MAX_TARGET - 1)}…` : one
}

function str(o: Record<string, unknown>, k: string): string | undefined {
  const v = o[k]
  return typeof v === 'string' && v.trim() ? v : undefined
}

/** Tool input arrives pretty-printed and possibly truncated, so parsing may fail: fall back to a key scan. */
function parse(input: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(input)
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) return v as Record<string, unknown>
  } catch {
    /* truncated: scan below */
  }
  const out: Record<string, unknown> = {}
  for (const k of TARGET_KEYS) {
    const m = new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`).exec(input)
    if (m) out[k] = m[1].replace(/\\n/g, '\n').replace(/\\\\/g, '\\').replace(/\\"/g, '"')
  }
  return out
}

export function toolReadout(name: string, input: string): ToolReadout {
  const o = parse(input)
  let target = ''
  for (const k of TARGET_KEYS) {
    const v = str(o, k)
    if (v) {
      target = clip(v)
      break
    }
  }
  let added = 0
  let removed = 0
  if (name === 'Edit') {
    added = lines(o.new_string)
    removed = lines(o.old_string)
  } else if (name === 'MultiEdit' && Array.isArray(o.edits)) {
    for (const e of o.edits) {
      if (typeof e !== 'object' || e === null) continue
      added += lines((e as Record<string, unknown>).new_string)
      removed += lines((e as Record<string, unknown>).old_string)
    }
  } else if (name === 'Write') {
    added = lines(o.content)
  }
  return { target, added, removed }
}
