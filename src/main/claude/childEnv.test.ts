import { describe, expect, it } from 'vitest'
import { buildChildEnv } from './childEnv'

const base = {
  PATH: 'C:\\Windows;C:\\Program Files\\Git\\cmd',
  USERPROFILE: 'C:\\Users\\me',
  ANTHROPIC_API_KEY: 'stray-env-key',
  ANTHROPIC_AUTH_TOKEN: 'stray-token',
  ELECTRON_RUN_AS_NODE: '1'
}

describe('buildChildEnv', () => {
  it('api-key mode sets the stored key and keeps PATH', () => {
    const env = buildChildEnv('api-key', 'test-key', base)
    expect(env.ANTHROPIC_API_KEY).toBe('test-key')
    expect(env.ANTHROPIC_AUTH_TOKEN).toBeUndefined()
    expect(env.PATH).toBe(base.PATH)
    expect(env.USERPROFILE).toBe(base.USERPROFILE)
    expect(env.DESKTOP_HUB_SESSION).toBe('1')
  })

  it('api-key mode can isolate the config dir (public build); local-login never does', () => {
    expect(buildChildEnv('api-key', 'k', base, 'C:\hub\cfg').CLAUDE_CONFIG_DIR).toBe('C:\hub\cfg')
    expect(buildChildEnv('api-key', 'k', base)).not.toHaveProperty('CLAUDE_CONFIG_DIR')
    expect(buildChildEnv('local-login', null, base, 'C:\hub\cfg')).not.toHaveProperty('CLAUDE_CONFIG_DIR')
  })

  it('local-login mode strips both credential vars and keeps PATH', () => {
    const env = buildChildEnv('local-login', null, base)
    expect(env).not.toHaveProperty('ANTHROPIC_API_KEY')
    expect(env).not.toHaveProperty('ANTHROPIC_AUTH_TOKEN')
    expect(env.PATH).toBe(base.PATH)
  })

  it('never passes ELECTRON_RUN_AS_NODE to the native CLI', () => {
    expect(buildChildEnv('local-login', null, base)).not.toHaveProperty('ELECTRON_RUN_AS_NODE')
  })

  it('does not mutate the parent env', () => {
    const copy = { ...base }
    buildChildEnv('local-login', null, copy)
    expect(copy).toEqual(base)
  })

  it('api-key mode without a key throws', () => {
    expect(() => buildChildEnv('api-key', null, base)).toThrow()
  })
})
