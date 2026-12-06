// Mouth shapes for the pet while the mirrored inputs say it talks but no shapes arrive (HUD hidden or timers throttled).
/** How long the mirrored mouth shape may stay unchanged before the pet makes its own. */
export const STALE_MS = 400

/** A made-up mouth shape (0..7) when the mirrored one has been still too long while talking; null = use the mirrored one. */
export function fakeViseme(talking: boolean, lastChangeMs: number, nowMs: number, rand: () => number): number | null {
  if (!talking || nowMs - lastChangeMs < STALE_MS) return null
  return Math.min(7, Math.floor(rand() * 8))
}
