/** Named layouts of one page (phase 57): click a name to switch; in edit mode also save the current one and delete. */
import { useEffect, useState } from 'react'
import { MAX_PRESET_NAME, presetName, type Layout, type LayoutPreset } from '@shared/ui/layout'

interface Props {
  page: string
  edit: boolean
  /** The layout on screen; "Save" stores this. */
  layout: Layout
  onApply: (layout: Layout) => void
}

export function LayoutPresets({ page, edit, layout, onApply }: Props): React.JSX.Element | null {
  const [presets, setPresets] = useState<LayoutPreset[]>([])
  const [name, setName] = useState('')
  /** Preset whose delete button was pressed once. */
  const [confirm, setConfirm] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    window.hub.layout
      .presets(page)
      .then((p) => live && setPresets(p))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [page])

  useEffect(() => {
    setConfirm(null)
    setError(null)
  }, [edit])

  const run = (op: Promise<LayoutPreset[]>): void => {
    setError(null)
    setConfirm(null)
    op.then(setPresets).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  const clean = presetName(name)
  const save = (): void => {
    if (!clean) return
    run(window.hub.layout.savePreset(page, clean, layout))
    setName('')
  }

  if (!edit && presets.length === 0) return null
  return (
    <div className="layout-presets" role="group" aria-label="Layout presets" data-testid="layout-presets">
      {presets.length > 0 && <span className="dim">Presets:</span>}
      {presets.map((p) => (
        <span key={p.name} className="preset">
          <button className="btn small" data-testid="preset-apply" title={`Switch to the "${p.name}" layout`} onClick={() => onApply(p.layout)}>
            {p.name}
          </button>
          {edit && (
            <button
              className="btn small"
              data-testid="preset-delete"
              aria-label={`Delete preset ${p.name}`}
              onClick={() => (confirm === p.name ? run(window.hub.layout.deletePreset(page, p.name)) : setConfirm(p.name))}
            >
              {confirm === p.name ? 'Delete?' : '✕'}
            </button>
          )}
        </span>
      ))}
      {edit && (
        <>
          <input
            className="search"
            data-testid="preset-name"
            aria-label="Preset name"
            placeholder="Preset name"
            maxLength={MAX_PRESET_NAME}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
          />
          <button className="btn small" data-testid="preset-save" disabled={!clean} onClick={save}>
            {presets.some((p) => p.name === clean) ? 'Replace preset' : 'Save preset'}
          </button>
        </>
      )}
      {error && <span className="error">{error}</span>}
    </div>
  )
}
