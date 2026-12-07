/**
 * Short face expressions that app events put on top of whatever pose and mood play (issue 49): what each adds to the
 * face. A rig ignores what it has no parameter for. The motion code eases into and out of them. Pure and tested.
 */
import type { MoodFace } from './mood'

export const EXPRESSIONS = ['shy', 'annoyed', 'proud', 'sleepy'] as const
export type Expression = (typeof EXPRESSIONS)[number]

const FACES: Record<Expression, Partial<MoodFace>> = {
  shy: { headX: -0.6, headY: -0.5, headZ: 0.7, eyeX: 0.8, eyeY: -0.7, blush: 1, tilt: -0.9, smile: 0.4, lid: 0.25 },
  annoyed: { headX: 0.3, headZ: -0.25, eyeX: -0.6, brow: -0.5, tilt: 0.9, browForm: -0.4, form: -0.7, lid: 0.3 },
  proud: { headY: 0.45, headZ: 0.2, lean: -0.4, brow: 0.35, browForm: 1, smile: 0.9, blush: 0.2, lid: 0.15 },
  sleepy: { headY: -0.3, headZ: 0.5, eyeY: -0.3, brow: -0.25, tilt: -0.3, lid: 0.55, mouth: 0.15 }
}

/** What a still face may keep in calm mode: no head or body movement. */
const CALM_KEYS = ['blush', 'tilt', 'brow', 'browForm', 'smile', 'form', 'lid'] as const

export function expressionFace(expression: Expression | null, calm = false): Partial<MoodFace> {
  if (!expression) return {}
  const face = FACES[expression]
  if (!calm) return face
  return Object.fromEntries(CALM_KEYS.flatMap((k) => (face[k] === undefined ? [] : [[k, face[k]]])))
}
