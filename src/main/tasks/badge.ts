import type { TaskSummary } from '@shared/notifications/tasks'

export type Rgb = readonly [number, number, number]

/** Badge colour for the tray icon: waiting (amber) beats failed (red) beats running (green); none when quiet. */
export function badgeColor(s: TaskSummary): Rgb | null {
  if (s.waiting) return [255, 176, 0]
  if (s.failed) return [255, 64, 64]
  if (s.running) return [64, 220, 130]
  return null
}

/**
 * Paints a filled dot in the bottom-right corner of a BGRA bitmap (Electron's `toBitmap()` order on Windows).
 * Returns a copy; the input is not touched.
 */
export function paintBadge(bgra: Buffer, width: number, height: number, [r, g, b]: Rgb): Buffer {
  const out = Buffer.from(bgra)
  const radius = Math.max(2, Math.round(Math.min(width, height) * 0.28))
  const cx = width - radius - 0.5
  const cy = height - radius - 0.5
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - cx, y - cy)
      if (d > radius + 0.5) continue
      const i = (y * width + x) * 4
      // Dark rim one pixel wide so the dot reads on light and dark taskbars.
      const rim = d > radius - 1
      out[i] = rim ? 20 : b
      out[i + 1] = rim ? 20 : g
      out[i + 2] = rim ? 20 : r
      out[i + 3] = 255
    }
  }
  return out
}
