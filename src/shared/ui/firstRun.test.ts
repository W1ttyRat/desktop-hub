import { describe, expect, it } from 'vitest'
import { FIRST_RUN_STEPS, isExistingInstall, nextStep } from './firstRun'

describe('first run', () => {
  it('walks the steps and stops at the last', () => {
    expect(nextStep('signin')).toBe('projects')
    expect(nextStep('voice')).toBe('done')
    expect(nextStep('done')).toBe('done')
    expect(FIRST_RUN_STEPS[0]).toBe('signin')
  })

  it('treats a saved sign-in or window as an existing install', () => {
    expect(isExistingInstall({ authMode: null, encryptedApiKey: null, hudWindow: null })).toBe(false)
    expect(isExistingInstall({ authMode: 'api-key', encryptedApiKey: null, hudWindow: null })).toBe(true)
    expect(isExistingInstall({ authMode: null, encryptedApiKey: null, hudWindow: { x: 0 } })).toBe(true)
  })
})
