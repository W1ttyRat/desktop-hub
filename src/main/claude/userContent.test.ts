// Tests that attached images survive the round trip through SDK message content and the transcript.
import { describe, expect, it } from 'vitest'
import { mapMessageBody } from './mapMessage'
import { imagesOf, toChatImage, userContent } from './userContent'

const image = toChatImage({ mediaType: 'image/png', data: Uint8Array.from([1, 2, 3]) })

describe('user content', () => {
  it('keeps text without images a plain string', () => {
    expect(userContent('hi', [])).toBe('hi')
  })

  it('round-trips images through the SDK message content', () => {
    const content = userContent('look', [image])
    expect(content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AQID' } },
      { type: 'text', text: 'look' }
    ])
    expect(imagesOf(content)).toEqual([image])
    expect(userContent('', [image])).toHaveLength(1)
  })

  it('shows a stored message with images as one item', () => {
    expect(mapMessageBody('user', { content: userContent('look', [image]) }, 'k', true)).toEqual([
      { kind: 'user', id: 'k:0', text: 'look', images: [image] }
    ])
    expect(mapMessageBody('user', { content: userContent('', [image]) }, 'k', true)).toEqual([
      { kind: 'user', id: 'k:0', text: '', images: [image] }
    ])
    // Live messages are echoed when sent, not from the SDK stream.
    expect(mapMessageBody('user', { content: userContent('look', [image]) }, 'k', false)).toEqual([])
  })
})
