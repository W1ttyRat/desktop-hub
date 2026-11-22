import { describe, expect, it, vi } from 'vitest'
import { freshPersonaLine, textFromMessagesResponse, type PersonaDeps } from './persona'

const base = (over: Partial<PersonaDeps>): PersonaDeps => ({
  mode: 'api-key',
  apiKey: 'k'.repeat(30),
  env: {},
  oneShot: vi.fn(async () => ({ ok: true, text: '' })),
  ...over
})

describe('freshPersonaLine', () => {
  it('mode (a): calls the Messages API with Haiku and cleans the reply', async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: '"Nailed it."\n' }] }) }))
    const line = await freshPersonaLine('done', base({ fetchFn }))
    expect(line).toBe('Nailed it.')
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.headers['x-api-key']).toBeDefined()
    expect(JSON.parse(init.body).model).toBe('claude-haiku-5-5')
  })

  it('mode (a): null on HTTP error, thrown error or missing key', async () => {
    expect(await freshPersonaLine('done', base({ fetchFn: async () => ({ ok: false, json: async () => ({}) }) }))).toBeNull()
    expect(
      await freshPersonaLine('done', base({ fetchFn: async () => { throw new Error('offline') } }))
    ).toBeNull()
    expect(await freshPersonaLine('done', base({ apiKey: null }))).toBeNull()
  })

  it('mode (b): one-shot with no setting sources, tools or MCP, one turn', async () => {
    const oneShot = vi.fn(async () => ({ ok: true, text: 'Sure thing.' }))
    const line = await freshPersonaLine('poke', base({ mode: 'local-login', apiKey: null, oneShot }))
    expect(line).toBe('Sure thing.')
    const extra = (oneShot.mock.calls[0] as unknown[])[2] as Record<string, unknown>
    expect(extra).toMatchObject({ settingSources: [], tools: [], mcpServers: {}, maxTurns: 1 })
  })

  it('mode (b): null when the query fails', async () => {
    expect(await freshPersonaLine('poke', base({ mode: 'local-login', oneShot: async () => ({ ok: false, text: '' }) }))).toBeNull()
  })
})

describe('textFromMessagesResponse', () => {
  it('joins text blocks and tolerates junk', () => {
    expect(textFromMessagesResponse({ content: [{ type: 'text', text: 'a' }, { type: 'other' }, { type: 'text', text: 'b' }] })).toBe('ab')
    expect(textFromMessagesResponse(null)).toBe('')
    expect(textFromMessagesResponse({})).toBe('')
  })
})
