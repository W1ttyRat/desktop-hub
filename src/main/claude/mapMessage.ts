import type { SessionEventBody } from '@shared/ipc'
import { imagesOf } from './userContent'

const MAX_TOOL_TEXT = 4000

const clip = (s: string): string =>
  s.length > MAX_TOOL_TEXT ? `${s.slice(0, MAX_TOOL_TEXT)}\n… (${s.length - MAX_TOOL_TEXT} more characters)` : s

interface Block {
  type?: string
  text?: string
  id?: string
  name?: string
  input?: unknown
  tool_use_id?: string
  content?: unknown
  is_error?: boolean
}

const blocksOf = (content: unknown): Block[] => (Array.isArray(content) ? (content as Block[]) : [])

function resultText(content: unknown): string {
  if (typeof content === 'string') return content
  return blocksOf(content)
    .map((b) => (b.type === 'text' && typeof b.text === 'string' ? b.text : `[${b.type ?? 'content'}]`))
    .join('\n')
}

/**
 * Turn the `message` payload of an assistant/user SDK message (live or from history) into transcript items.
 * Thinking blocks are dropped. User text is kept only for history (live user text is echoed by the manager
 * when it is sent), so `includeUserText` is false for live messages.
 */
export function mapMessageBody(
  role: 'user' | 'assistant',
  message: unknown,
  key: string,
  includeUserText: boolean
): SessionEventBody[] {
  const content = (message as { content?: unknown } | null)?.content
  const out: SessionEventBody[] = []
  if (role === 'user' && typeof content === 'string') {
    if (includeUserText && content.trim()) out.push({ kind: 'user', id: key, text: content })
    return out
  }
  // A message with images is one transcript item, whatever blocks it was stored as.
  const images = role === 'user' && includeUserText ? imagesOf(content) : []
  if (images.length) {
    const text = blocksOf(content)
      .flatMap((b) => (b.type === 'text' && b.text?.trim() ? [b.text] : []))
      .join('\n')
    return [{ kind: 'user', id: `${key}:0`, text, images }]
  }
  blocksOf(content).forEach((b, i) => {
    const id = `${key}:${i}`
    if (role === 'assistant') {
      if (b.type === 'text' && b.text?.trim()) out.push({ kind: 'text', id, text: b.text })
      else if (b.type === 'tool_use') {
        out.push({ kind: 'tool_use', id: b.id ?? id, name: b.name ?? 'tool', input: clip(JSON.stringify(b.input ?? {}, null, 2)) })
      }
    } else if (b.type === 'tool_result') {
      out.push({ kind: 'tool_result', id: b.tool_use_id ?? id, text: clip(resultText(b.content)), isError: b.is_error === true })
    } else if (b.type === 'text' && includeUserText && b.text?.trim()) {
      out.push({ kind: 'user', id, text: b.text })
    }
  })
  return out
}
