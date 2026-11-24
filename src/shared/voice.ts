// Voice contracts and pure helpers shared by main and renderer (phase 10).
import { VISEME_COUNT } from './mascot'

/**
 * Windows SAPI has 22 visemes (0 = silence). The mascot has 8 mouth shapes
 * (0 closed, 1 small round, 2 wide-ish, 3 wide open, 4 half, 5 open, 6 smile, 7 round open),
 * (mouth overlays are gone since phase 37e; kept for the mascot input). Index = SAPI viseme id.
 */
export const SAPI_TO_MOUTH: readonly number[] = [
  0, // 0  silence
  5, // 1  ae ax ah
  3, // 2  aa
  7, // 3  ao
  4, // 4  ey eh uh
  4, // 5  er
  6, // 6  y iy ih ix
  1, // 7  w uw
  5, // 8  ow
  3, // 9  aw
  5, // 10 oy
  3, // 11 ay
  4, // 12 h
  6, // 13 r
  4, // 14 l
  6, // 15 s z
  1, // 16 sh ch jh zh
  6, // 17 th dh
  1, // 18 f v
  4, // 19 d t n
  4, // 20 k g ng
  0 // 21 p b m (lips closed)
]

export function mouthForSapiViseme(id: number): number {
  const m = SAPI_TO_MOUTH[Math.trunc(id)]
  return m === undefined ? 0 : Math.min(m, VISEME_COUNT - 1)
}

/** Longest text that is spoken; the rest of a long reply stays on screen only. */
export const MAX_SPOKEN_CHARS = 700

/** Turn a Markdown reply into something worth reading aloud: no code, URLs or markup. */
export function stripForSpeech(md: string, maxChars = MAX_SPOKEN_CHARS): string {
  let t = md
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/~~~[\s\S]*?(~~~|$)/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>\n]+>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/`([^`\n]*)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*([-*+]|\d+[.)])\s+/gm, '')
    .replace(/^\s*[-*_|:\s]{3,}$/gm, ' ')
    .replace(/[*_~|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length > maxChars) {
    const cut = t.slice(0, maxChars)
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
    t = end > maxChars * 0.4 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…'
  }
  return t
}

/** Main → renderer. */
export type VoiceEvent =
  | { kind: 'viseme'; id: number; ms: number }
  | { kind: 'speak-start' }
  | { kind: 'speak-end' }
  | { kind: 'error'; message: string }

/** What the PowerShell host prints, one JSON object per line. */
export type HostEvent =
  | { t: 'ready'; recognizer: boolean }
  | { t: 'listening' }
  | { t: 'heard'; text: string }
  | { t: 'viseme'; id: number; ms: number }
  | { t: 'speak-start' }
  | { t: 'speak-end' }
  | { t: 'wav-done' }
  | { t: 'error'; message: string }

/** What the host reads on stdin, one JSON object per line. `b64` = UTF-8 text, base64 (never interpolated into code). */
export type HostCommand =
  | { c: 'listen-start' }
  | { c: 'listen-stop' }
  | { c: 'speak'; b64: string }
  | { c: 'stop-speak' }
  /** Test-only: synthesize `b64` text to a WAV file / recognize a WAV file. */
  | { c: 'wav-synth'; b64: string; path: string }
  | { c: 'wav-listen'; path: string }
  | { c: 'quit' }

export function parseHostLine(line: string): HostEvent | null {
  let o: unknown
  try {
    o = JSON.parse(line.replace(/^﻿/, ''))
  } catch {
    return null
  }
  if (typeof o !== 'object' || o === null) return null
  const r = o as Record<string, unknown>
  switch (r.t) {
    case 'ready':
      return { t: 'ready', recognizer: r.recognizer === true }
    case 'listening':
    case 'speak-start':
    case 'speak-end':
    case 'wav-done':
      return { t: r.t }
    case 'heard':
      return { t: 'heard', text: typeof r.text === 'string' ? r.text.trim() : '' }
    case 'viseme':
      return typeof r.id === 'number' ? { t: 'viseme', id: r.id, ms: typeof r.ms === 'number' ? r.ms : 0 } : null
    case 'error':
      return { t: 'error', message: typeof r.message === 'string' ? r.message : 'Voice error' }
    default:
      return null
  }
}
