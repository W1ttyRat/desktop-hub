/** The pet's hit area: an ellipse around the head, hair crest and shoulders, in a square window of `size` px. */
export function isOverMascot(x: number, y: number, size: number): boolean {
  const dx = (x - size * 0.5) / (size * 0.38)
  const dy = (y - size * 0.52) / (size * 0.44)
  return dx * dx + dy * dy <= 1
}
