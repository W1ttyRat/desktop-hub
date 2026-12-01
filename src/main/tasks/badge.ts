import type { TaskSummary } from '@shared/notifications/tasks'

export type Rgb = readonly [number, number, number]

/** Badge colour for the tray icon and taskbar overlay: waiting (amber) beats failed (red) beats running (green); none when quiet. */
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
export function paintBadge(bgra: Buffer, width: number, height: number, color: Rgb): Buffer {
  const radius = Math.max(2, Math.round(Math.min(width, height) * 0.28))
  return paintDot(Buffer.from(bgra), width, height, color, radius, width - radius - 0.5, height - radius - 0.5)
}

/** Draws a rimmed dot into `out` and returns it. */
function paintDot(out: Buffer, width: number, height: number, [r, g, b]: Rgb, radius: number, cx: number, cy: number): Buffer {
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

/** A BGRA bitmap holding only the dot, filling the square: the taskbar overlay icon. */
export function dotBitmap(size: number, color: Rgb): Buffer {
  return paintDot(Buffer.alloc(size * size * 4), size, size, color, size / 2 - 0.5, (size - 1) / 2, (size - 1) / 2)
}
