import { describe, expect, it } from 'vitest'
import { DEFAULT_COMPANION } from './desktop'
import { initialMascot } from '../mascot/mascot'
import { BROWSER_APP_PATTERN, WATCH_LOOK, allowedMedia, mediaPetPose, presentMedia, toMediaKind } from './media'

describe('media kinds', () => {
  it('accepts only the known kinds', () => {
    expect(toMediaKind('video')).toBe('video')
    expect(toMediaKind('a title')).toBe('none')
    expect(toMediaKind(true)).toBe('none')
  })
  it('knows browser app ids and not players', () => {
    const re = new RegExp(BROWSER_APP_PATTERN, 'i')
    for (const id of ['Chrome', 'MSEdge', 'Microsoft.MicrosoftEdge.Stable_8wekyb3d8bbwe!App', '308046B0AF4A39CB', 'Brave', 'OperaSoftware.OperaStable']) {
      expect(re.test(id)).toBe(true)
    }
    for (const id of ['SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', 'Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic']) {
      expect(re.test(id)).toBe(false)
    }
  })
  it('has separate toggles, both off in calm mode', () => {
    expect(allowedMedia(DEFAULT_COMPANION, 'video', false)).toBe('video')
    expect(allowedMedia({ ...DEFAULT_COMPANION, watch: false }, 'video', false)).toBe('none')
    expect(allowedMedia({ ...DEFAULT_COMPANION, watch: false }, 'music', false)).toBe('music')
    expect(allowedMedia({ ...DEFAULT_COMPANION, dance: false }, 'music', false)).toBe('none')
    expect(allowedMedia(DEFAULT_COMPANION, 'music', true)).toBe('none')
  })
  it('picks the pet pose, standing or seated', () => {
    expect([mediaPetPose('video', false), mediaPetPose('video', true)]).toEqual(['watch', 'perch_watch'])
    expect([mediaPetPose('music', false), mediaPetPose('music', true)]).toEqual(['dance', 'perch_music'])
    expect([mediaPetPose('none', false), mediaPetPose('none', true)]).toEqual([null, 'perch'])
  })
})

describe('presentMedia', () => {
  it('changes only a resting mascot', () => {
    expect(presentMedia(initialMascot, 'music').pose).toBe('dance')
    expect(presentMedia({ ...initialMascot, pose: 'perch' }, 'video').pose).toBe('perch_watch')
    for (const pose of ['walk', 'run', 'dangle', 'wave', 'laydown_sleep'] as const) {
      expect(presentMedia({ ...initialMascot, pose }, 'video').pose).toBe(pose)
    }
    expect(presentMedia({ ...initialMascot, state: 'thinking' }, 'music').pose).toBe('stand')
    expect(presentMedia(initialMascot, 'none')).toBe(initialMascot)
  })
  it('wakes it up and looks at the screen while watching', () => {
    const s = presentMedia({ ...initialMascot, state: 'sleeping', pose: 'sleep' }, 'video')
    expect(s).toMatchObject({ pose: 'watch', state: 'idle', lookX: WATCH_LOOK.x, lookY: WATCH_LOOK.y })
    expect(presentMedia({ ...initialMascot, state: 'sleeping', pose: 'dance' }, 'none').state).toBe('idle')
  })
})
