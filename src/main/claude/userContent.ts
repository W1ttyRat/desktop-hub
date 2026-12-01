// Converts between attached images, the SDK user message content and the transcript's image items.
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import { isImageType, type ChatImage, type ImageUpload } from '@shared/chat/images'

export const toChatImage = (u: ImageUpload): ChatImage => ({
  mediaType: u.mediaType,
  base64: Buffer.from(u.data).toString('base64')
})

/** Plain text stays a string; with images the content is blocks, images first. */
export function userContent(text: string, images: ChatImage[]): SDKUserMessage['message']['content'] {
  if (!images.length) return text
  return [
    ...images.map((i) => ({
      type: 'image' as const,
      source: { type: 'base64' as const, media_type: i.mediaType, data: i.base64 }
    })),
    ...(text ? [{ type: 'text' as const, text }] : [])
  ]
}

/** The base64 images in a stored user message's content. */
export function imagesOf(content: unknown): ChatImage[] {
  if (!Array.isArray(content)) return []
  return content.flatMap((b: { type?: unknown; source?: { type?: unknown; media_type?: unknown; data?: unknown } } | null) => {
    const s = b?.type === 'image' ? b.source : undefined
    return s?.type === 'base64' && isImageType(s.media_type) && typeof s.data === 'string'
      ? [{ mediaType: s.media_type, base64: s.data }]
      : []
  })
}
