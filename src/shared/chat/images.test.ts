// Tests for the chat image rules: type sniffing, downscale size and the upload and draft limits.
import { describe, expect, it } from 'vitest'
import { checkUploads, draftLimitError, fitWithin, MAX_IMAGE_BYTES, MAX_IMAGES, sniffImageType } from './images'

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])

describe('chat images', () => {
  it('reads the type from the bytes', () => {
    expect(sniffImageType(PNG)).toBe('image/png')
    expect(sniffImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg')
    expect(sniffImageType(new TextEncoder().encode('GIF89a'))).toBe('image/gif')
    expect(sniffImageType(new TextEncoder().encode('RIFF0000WEBP'))).toBe('image/webp')
    expect(sniffImageType(new TextEncoder().encode('RIFF0000WAVE'))).toBeNull()
    expect(sniffImageType(new TextEncoder().encode('<svg/>'))).toBeNull()
  })

  it('scales the longest side down, never up', () => {
    expect(fitWithin(4000, 1000, 2000)).toEqual({ width: 2000, height: 500 })
    expect(fitWithin(100, 50, 2000)).toEqual({ width: 100, height: 50 })
  })

  it('limits the count and total size of images', () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES)
    big.set(PNG)
    expect(checkUploads(Array(4).fill({ data: big }))).toHaveLength(4)
    expect(() => checkUploads(Array(5).fill({ data: big }))).toThrow('MB of images')

    const small = { mediaType: 'image/png' as const, base64: 'AQID' }
    const large = { mediaType: 'image/png' as const, base64: 'A'.repeat((MAX_IMAGE_BYTES * 4) / 3) }
    expect(draftLimitError([], small)).toBeNull()
    expect(draftLimitError(Array(MAX_IMAGES).fill(small), small)).toContain(`${MAX_IMAGES} images`)
    expect(draftLimitError(Array(3).fill(large), large)).toBeNull()
    expect(draftLimitError(Array(4).fill(large), small)).toContain('MB of images')
  })

  it('accepts only real images within the limits', () => {
    expect(checkUploads(undefined)).toEqual([])
    expect(checkUploads([{ mediaType: 'image/jpeg', data: PNG }])).toEqual([{ mediaType: 'image/png', data: PNG }])
    expect(() => checkUploads('C:/secret.png')).toThrow()
    expect(() => checkUploads([{ data: 'C:/secret.png' }])).toThrow()
    expect(() => checkUploads([{ data: new Uint8Array(4) }])).toThrow()
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1)
    big.set(PNG)
    expect(() => checkUploads([{ data: big }])).toThrow('too large')
    expect(() => checkUploads(Array(MAX_IMAGES + 1).fill({ data: PNG }))).toThrow()
  })
})
