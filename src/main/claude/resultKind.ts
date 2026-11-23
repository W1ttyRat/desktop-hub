export interface ResultInfo {
  subtype: string
  isError: boolean
  result?: string
}

export type ResultOutcome = { kind: 'ok' } | { kind: 'stopped' } | { kind: 'failed'; error: string }

/**
 * Maps an SDK result message to what the user should see. Interrupting a reply makes the SDK end the turn with
 * `error_during_execution`; that is a user action, not a failure, so it is reported as "stopped".
 */
export function classifyResult(m: ResultInfo, interrupted: boolean): ResultOutcome {
  if (interrupted && m.subtype === 'error_during_execution') return { kind: 'stopped' }
  if (m.subtype === 'success' && !m.isError) return { kind: 'ok' }
  return { kind: 'failed', error: m.subtype === 'success' ? (m.result ?? 'unknown error') : m.subtype }
}
