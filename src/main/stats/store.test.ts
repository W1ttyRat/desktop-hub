import { describe, expect, it } from 'vitest'
import { createStatsStoreOn } from './store'

describe('stats store buffer', () => {
  it('writes nothing until flushed or listed, then writes once', () => {
    let writes = 0
    let saved: unknown = []
    const s = createStatsStoreOn({ get: () => saved, set: (v) => ((saved = v), writes++) })
    const t = Date.now()
    s.add({ t, kind: 'tool', project: null })
    s.add({ t: t + 1, kind: 'tool', project: null })
    expect(writes).toBe(0)
    expect(s.list()).toHaveLength(2)
    expect(writes).toBe(1)
    s.flush()
    expect(writes).toBe(1)
  })
})
