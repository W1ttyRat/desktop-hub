// The local named pipe the hook script writes to: one JSON event per connection. The input is only used for display.
import { createServer, type Server } from 'node:net'
import type { HookSignal } from './outsideSessions'

const MAX_BYTES = 1024 * 1024
export const MAX_INPUT = 4000

export function parseHookEvent(raw: string): HookSignal | null {
  let o: Record<string, unknown>
  try {
    const v: unknown = JSON.parse(raw.replace(/^﻿/, ''))
    if (typeof v !== 'object' || v === null) return null
    o = v as Record<string, unknown>
  } catch {
    return null
  }
  const { hook_event_name: event, session_id: sessionId, cwd, tool_name: toolName } = o
  if (event !== 'PermissionRequest') return null
  if (typeof sessionId !== 'string' || !sessionId || typeof cwd !== 'string' || !cwd) return null
  if (typeof toolName !== 'string' || !toolName) return null
  const input = JSON.stringify(o.tool_input ?? {})
  return { sessionId, cwd, toolName: toolName.slice(0, 100), input: input.slice(0, MAX_INPUT) }
}

export function listenForHooks(pipePath: string, onSignal: (h: HookSignal) => void): Server {
  const server = createServer((socket) => {
    const parts: Buffer[] = []
    let size = 0
    socket.on('data', (d: Buffer) => {
      size += d.length
      if (size > MAX_BYTES) socket.destroy()
      else parts.push(d)
    })
    socket.on('end', () => {
      const signal = parseHookEvent(Buffer.concat(parts).toString('utf8'))
      if (signal) onSignal(signal)
    })
    socket.on('error', () => {})
  })
  server.on('error', (e) => console.log(`[outside] hook pipe: ${e.message}`))
  server.listen(pipePath)
  return server
}
