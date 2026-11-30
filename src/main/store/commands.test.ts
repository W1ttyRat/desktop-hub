import { describe, expect, it } from 'vitest'
import { createCommandsStoreOn } from './commands'
import type { SavedCommand } from '@shared/tools/terminal'

describe('commands store', () => {
  it('round-trips per project and sanitizes', () => {
    let data: Record<string, SavedCommand[]> = {}
    const s = createCommandsStoreOn({ get: () => data, set: (v) => (data = v) })
    expect(s.get('C:\\a')).toEqual([])
    s.set('C:\\a', [{ id: '1', name: 'T', command: 'npm test', cwd: '' }, { id: '2', command: '' }])
    expect(s.get('C:\\a')).toHaveLength(1)
    expect(s.get('C:\\b')).toEqual([])
  })
})
