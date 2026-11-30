/** Puts the look settings on <html> as CSS variables; the UI scale itself is the window zoom, applied by main. */
import { CODE_FONTS, DEFAULT_APPEARANCE, readableAccent, UI_FONTS, type Appearance } from '@shared/ui/appearance'

let current: Appearance = DEFAULT_APPEARANCE

const setVar = (name: string, value: string | null): void => {
  const style = document.documentElement.style
  if (value === null) style.removeProperty(name)
  else style.setProperty(name, value)
}

/** Re-run after a theme change: the accent's readable shade depends on the theme's colours. */
export function applyAppearance(next: Appearance = current): void {
  current = next
  const root = document.documentElement
  root.dataset.density = next.density
  const ui = UI_FONTS.find((f) => f.id === next.uiFont)?.css ?? null
  const code = CODE_FONTS.find((f) => f.id === next.codeFont)?.css ?? null
  setVar('--font-body', ui)
  setVar('--font-display', ui)
  setVar('--font-mono', code)
  setVar('--code-font', code)
  setVar('--chat-size', `${next.chatSize}px`)
  setVar('--code-size', `${next.codeSize}px`)
  // `--panel2` is the lightest surface text sits on, so a colour readable there is readable everywhere.
  const panel = getComputedStyle(root).getPropertyValue('--panel2').trim()
  setVar('--secondary', next.accent && panel ? readableAccent(next.accent, panel) : null)
}

/** Load the stored settings and follow later changes. Returns the unsubscribe. */
export function watchAppearance(): () => void {
  void window.hub.appearance.get().then(applyAppearance)
  return window.hub.appearance.onChanged(applyAppearance)
}
