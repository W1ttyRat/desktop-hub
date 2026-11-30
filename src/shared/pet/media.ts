/** Phase 63: what is playing (video, music or nothing) and how the mascot shows it. Pure and tested. */
import type { CompanionSettings } from './desktop'
import type { MascotInputs } from '../mascot/mascot'
import type { Pose } from '../mascot/pose'

export const MEDIA_KINDS = ['none', 'music', 'video'] as const
export type MediaKind = (typeof MEDIA_KINDS)[number]

export const toMediaKind = (v: unknown): MediaKind => ((MEDIA_KINDS as readonly unknown[]).includes(v) ? (v as MediaKind) : 'none')

/**
 * App ids of web browsers. Windows reports browser video as "music", so anything a browser plays counts as video.
 * Used inside the desktop host (case-insensitive in PowerShell); the id itself never leaves it.
 */
export const BROWSER_APP_PATTERN = '^(chrome|chromium|msedge|microsoft\\.microsoftedge|firefox|mozilla|308046B0AF4A39CB|brave|opera|vivaldi)'

/** What the mascot reacts to: nothing in calm mode or when that kind's toggle is off. */
export function allowedMedia(s: CompanionSettings, kind: MediaKind, calm: boolean): MediaKind {
  if (calm || (kind === 'video' && !s.watch) || (kind === 'music' && !s.dance)) return 'none'
  return kind
}

/** The pose main forces on the pet while `kind` plays; null = none. */
export function mediaPetPose(kind: MediaKind, perched: boolean): Pose | null {
  if (kind === 'video') return perched ? 'perch_watch' : 'watch'
  if (kind === 'music') return perched ? 'perch_music' : 'dance'
  return perched ? 'perch' : null
}

export const isWatchPose = (p: Pose): boolean => p === 'watch' || p === 'perch_watch'
export const isMusicPose = (p: Pose): boolean => p === 'dance' || p === 'perch_music'

/** Where the eyes go while watching: the little screen drawn at the upper right. */
export const WATCH_LOOK = { x: 0.8, y: -0.15 } as const

/**
 * The inputs to draw. A resting mascot picks up what plays (walking, dragging, reactions and Claude activity keep
 * priority); in a watch or music pose it is awake, and while watching it looks at the screen.
 */
export function presentMedia(s: MascotInputs, kind: MediaKind): MascotInputs {
  const resting = s.pose === 'stand' || s.pose === 'sit' || s.pose === 'sleep' || s.pose === 'perch'
  const quiet = s.state === 'idle' || s.state === 'happy' || s.state === 'sleeping'
  const pose = kind !== 'none' && resting && quiet ? (mediaPetPose(kind, s.pose === 'perch') as Pose) : s.pose
  if (!isWatchPose(pose) && !isMusicPose(pose)) return s
  const awake = s.state === 'sleeping' ? { state: 'idle' as const, emotion: 'neutral' as const } : {}
  const look = isWatchPose(pose) ? { lookX: WATCH_LOOK.x, lookY: WATCH_LOOK.y } : {}
  return { ...s, ...awake, ...look, pose }
}
