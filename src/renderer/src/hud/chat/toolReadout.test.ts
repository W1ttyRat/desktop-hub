import { describe, expect, it } from 'vitest'
import { toolReadout } from './toolReadout'

describe('toolReadout', () => {
  it('reads the file and diff counts of an Edit', () => {
    const input = JSON.stringify({ file_path: 'src/a.ts', old_string: 'a\nb', new_string: 'a\nb\nc\nd' }, null, 2)
    expect(toolReadout('Edit', input)).toEqual({ target: 'src/a.ts', added: 4, removed: 2 })
  })
  it('counts every edit of a MultiEdit', () => {
    const input = JSON.stringify({ file_path: 'x', edits: [{ old_string: 'a', new_string: 'b\nc' }, { old_string: 'd', new_string: 'e' }] })
    expect(toolReadout('MultiEdit', input)).toEqual({ target: 'x', added: 3, removed: 2 })
  })
  it('counts the lines a Write adds', () => {
    expect(toolReadout('Write', JSON.stringify({ file_path: 'n.md', content: '1\n2\n3' }))).toEqual({ target: 'n.md', added: 3, removed: 0 })
  })
  it('shows the first line of a command, cut', () => {
    const r = toolReadout('Bash', JSON.stringify({ command: 'npm test\nsecond line' }))
    expect(r).toEqual({ target: 'npm test', added: 0, removed: 0 })
    expect(toolReadout('Bash', JSON.stringify({ command: 'y'.repeat(300) })).target.length).toBe(90)
  })
  it('survives truncated, non-JSON input', () => {
    const r = toolReadout('Read', '{\n  "file_path": "C:\\\\a\\\\b.ts",\n  "offs')
    expect(r.target).toBe('C:\\a\\b.ts')
    expect(toolReadout('Bash', 'not json at all')).toEqual({ target: '', added: 0, removed: 0 })
  })
})
