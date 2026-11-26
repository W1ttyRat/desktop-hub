/** Home > Appearance: every look setting in one place (theme, calm motion, scale, text, fonts, density, accent). */
import { LayoutSettings } from './LayoutSettings'
import { useEffect, useState } from 'react'
import { THEMES, type ThemeId } from '@shared/ipc'
import {
  CHAT_SIZE, CODE_FONTS, CODE_SIZE, DENSITIES, UI_FONTS, UI_SCALE, readableAccent,
  type Appearance, type CodeFontId, type Density, type UiFontId
} from '@shared/appearance'
import { THEME_LABELS } from '../theme/themes'
import { moveSettings, saveCalm } from '../mascot/roamSettings'
import { LayoutPicker } from '../mascot/page/LayoutPicker'
import { loadPageLayout, savePageLayout } from '../mascot/page/pageLayout'

interface Props {
  theme: ThemeId | null
  onTheme: (t: ThemeId) => void
}

interface SliderProps {
  id: string
  label: string
  unit: string
  range: { min: number; max: number }
  step?: number
  value: number
  onCommit: (v: number) => void
}

/** Saves on release: zooming while the pointer is still dragging would move the slider away from under it. */
function Slider({ id, label, unit, range, step = 1, value, onCommit }: SliderProps): React.JSX.Element {
  const [draft, setDraft] = useState<number | null>(null)
  const commit = (): void => {
    if (draft === null) return
    onCommit(draft)
    setDraft(null)
  }
  return (
    <label className="appearance-row">
      <span>{label}</span>
      <input
        type="range"
        data-testid={id}
        min={range.min}
        max={range.max}
        step={step}
        value={draft ?? value}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <output>
        {draft ?? value}
        {unit}
      </output>
    </label>
  )
}

export function AppearancePanel({ theme, onTheme }: Props): React.JSX.Element {
  const [a, setA] = useState<Appearance | null>(null)
  const [calm, setCalm] = useState(moveSettings.calm)
  const [accentShown, setAccentShown] = useState('#000000')
  const [pageLayout, setPageLayout] = useState(loadPageLayout)

  useEffect(() => {
    void window.hub.appearance.get().then(setA)
    return window.hub.appearance.onChanged(setA)
  }, [])

  // The colour in use right now (theme's own or the readable override), after the variables are applied.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--secondary').trim()
      if (v) setAccentShown(v)
    })
    return () => cancelAnimationFrame(frame)
  }, [a, theme])

  if (!a) return <section className="panel" />
  const set = (patch: Partial<Appearance>): void => void window.hub.appearance.set({ ...a, ...patch }).then(setA)
  const panel = getComputedStyle(document.documentElement).getPropertyValue('--panel2').trim()
  const adjusted = a.accent !== null && panel !== '' && readableAccent(a.accent, panel) !== a.accent

  return (
    <section className="panel appearance" data-testid="appearance-panel">
      <h1 className="panel-title">Appearance</h1>
      <div className="appearance-row">
        <span>Theme</span>
        <div className="theme-switcher" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={theme === t}
              aria-label={THEME_LABELS[t]}
              title={THEME_LABELS[t]}
              className={`swatch swatch-${t}${theme === t ? ' active' : ''}`}
              onClick={() => onTheme(t)}
            />
          ))}
        </div>
        <output>{theme ? THEME_LABELS[theme] : ''}</output>
      </div>
      <label className="row check" title="Fewer, slower flashes: never more than about 3 per second. Also stops HUD animations">
        <input
          type="checkbox"
          data-testid="move-calm"
          checked={calm}
          onChange={(e) => {
            saveCalm(e.target.checked)
            setCalm(e.target.checked)
          }}
        />
        Calm motion
      </label>

      <div className="appearance-row">
        <span>Mascot page design</span>
        <LayoutPicker
          value={pageLayout}
          onChange={(next) => {
            savePageLayout(next)
            setPageLayout(next)
          }}
        />
      </div>

      <h2 className="panel-title">Size</h2>
      <Slider id="ui-scale" label="Interface scale" unit="%" range={UI_SCALE} step={UI_SCALE.step} value={a.uiScale} onCommit={(uiScale) => set({ uiScale })} />
      <p className="dim small">Ctrl+plus and Ctrl+minus change the scale, Ctrl+0 sets 100%. Ctrl+Shift+0 restores every default below.</p>
      <Slider id="chat-size" label="Chat text" unit=" px" range={CHAT_SIZE} value={a.chatSize} onCommit={(chatSize) => set({ chatSize })} />
      <Slider id="code-size" label="Terminal and code text" unit=" px" range={CODE_SIZE} value={a.codeSize} onCommit={(codeSize) => set({ codeSize })} />
      <label className="appearance-row">
        <span>Density</span>
        <select className="select" data-testid="density" value={a.density} onChange={(e) => set({ density: e.target.value as Density })}>
          {DENSITIES.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>

      <h2 className="panel-title">Fonts and colour</h2>
      <label className="appearance-row">
        <span>Interface font</span>
        <select className="select" data-testid="ui-font" value={a.uiFont} onChange={(e) => set({ uiFont: e.target.value as UiFontId })}>
          {UI_FONTS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <label className="appearance-row">
        <span>Code font</span>
        <select className="select" data-testid="code-font" value={a.codeFont} onChange={(e) => set({ codeFont: e.target.value as CodeFontId })}>
          {CODE_FONTS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <div className="appearance-row">
        <span>Accent colour</span>
        <input type="color" data-testid="accent" aria-label="Accent colour" value={a.accent ?? accentShown} onChange={(e) => set({ accent: e.target.value })} />
        <button className="btn small" disabled={a.accent === null} onClick={() => set({ accent: null })}>
          Theme colour
        </button>
      </div>
      {adjusted && <p className="dim small">That colour is hard to read on this theme, so the {accentShown} shade of it is used.</p>}

      <div className="row">
        <button className="btn" data-testid="appearance-reset" onClick={() => void window.hub.appearance.reset().then(setA)}>
          Reset appearance
        </button>
        <span className="dim small">Theme and calm motion stay as they are.</span>
      </div>

      <LayoutSettings />
    </section>
  )
}
