// Pure rules for images attached to a chat message: accepted types, limits, type sniffing and downscale size.
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const
export type ImageType = (typeof IMAGE_TYPES)[number]

/** What the renderer sends to main: the image's bytes, never a file path. */
export interface ImageUpload {
  mediaType: ImageType
  data: Uint8Array
}

/** An image in the transcript, ready for a `data:` URL. */
export interface ChatImage {
  mediaType: ImageType
  base64: string
}

export const MAX_IMAGES = 8
/** Largest file accepted from paste or drop, before any downscaling. */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024
/** Largest image sent: the API allows 5 MB of base64, which is 3/4 of that in bytes. */
export const MAX_IMAGE_BYTES = 3_750_000
/** All images of one message. The API caps a request at 32 MB; as base64 this is 20 MB, the rest is for context. */
export const MAX_TOTAL_IMAGE_BYTES = 15_000_000
/** Longest side sent; the API rejects larger sides in requests with many images. */
export const MAX_IMAGE_EDGE = 2000

export const isImageType = (v: unknown): v is ImageType => IMAGE_TYPES.includes(v as ImageType)

/** The type the bytes really are (by their magic numbers), or null. */
export function sniffImageType(b: Uint8Array): ImageType | null {
  const has = (at: number, sig: number[]): boolean => sig.every((v, i) => b[at + i] === v)
  if (has(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (has(0, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (has(0, [0x47, 0x49, 0x46, 0x38])) return 'image/gif'
  if (has(0, [0x52, 0x49, 0x46, 0x46]) && has(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp'
  return null
}

/** The size scaled down (never up) so the longest side is at most `maxEdge`. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const k = Math.min(1, maxEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

const TOO_MANY = `A message can have at most ${MAX_IMAGES} images.`
const TOO_MUCH = `A message can have at most ${MAX_TOTAL_IMAGE_BYTES / 1_000_000} MB of images.`

const decodedBytes = (base64: string): number => (base64.length * 3) / 4 - (/=*$/.exec(base64)?.[0].length ?? 0)

/** Why `next` can't join the waiting images, or null if it can. */
export function draftLimitError(waiting: ChatImage[], next: ChatImage): string | null {
  if (waiting.length >= MAX_IMAGES) return TOO_MANY
  const total = [...waiting, next].reduce((sum, i) => sum + decodedBytes(i.base64), 0)
  return total > MAX_TOTAL_IMAGE_BYTES ? TOO_MUCH : null
}

/** Main's check of what arrived over IPC. The media type comes from the bytes, not from the sender. */
export function checkUploads(v: unknown): ImageUpload[] {
  if (v === undefined) return []
  if (!Array.isArray(v) || v.length > MAX_IMAGES) throw new Error(TOO_MANY)
  let total = 0
  return v.map((x: unknown) => {
    const data = (x as { data?: unknown } | null)?.data
    if (!(data instanceof Uint8Array)) throw new Error('Invalid image')
    if (data.byteLength > MAX_IMAGE_BYTES) throw new Error('An image is too large.')
    total += data.byteLength
    if (total > MAX_TOTAL_IMAGE_BYTES) throw new Error(TOO_MUCH)
    const mediaType = sniffImageType(data)
    if (!mediaType) throw new Error('Only PNG, JPG, GIF and WebP images can be sent.')
    return { mediaType, data }
  })
}
