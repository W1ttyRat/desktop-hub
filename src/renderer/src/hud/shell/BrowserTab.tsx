import { useEffect, useRef, useState } from 'react'
import { normalizeBrowserUrl, type BrowserState } from '@shared/tools/browser'

interface Props {
  id: string
  /** First address to load when the tab is created. */
  initialUrl?: string
  /** False while an overlay (palette, drawer) is open: the native view would draw on top of it. */
  visible: boolean
}

/** Address bar + back / forward / reload; the page itself is a main-owned view drawn over `.browser-view`. */
export function BrowserTab({ id, initialUrl, visible }: Props): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<BrowserState | null>(null)
  const [address, setAddress] = useState(initialUrl ?? '')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const editingRef = useRef(false)
  editingRef.current = editing

  useEffect(() => {
    const off = window.hub.browser.onState((s) => {
      if (s.id !== id) return
      setState(s)
      if (!editingRef.current && s.url) setAddress(s.url)
    })
    window.hub.browser
      .open(id, initialUrl)
      .then(setState)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
    return off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Keep the native view glued to the placeholder (or hidden).
  useEffect(() => {
    const el = host.current
    if (!el) return
    const send = (): void => {
      if (!visible) return window.hub.browser.setBounds(id, null)
      const r = el.getBoundingClientRect()
      window.hub.browser.setBounds(id, { x: r.left, y: r.top, width: r.width, height: r.height })
    }
    send()
    const ro = new ResizeObserver(send)
    ro.observe(el)
    window.addEventListener('resize', send)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', send)
      window.hub.browser.setBounds(id, null)
    }
  }, [id, visible])

  const go = (): void => {
    const url = normalizeBrowserUrl(address)
    if (!url) {
      setError('Only http:// and https:// addresses can be opened here.')
      return
    }
    setError(null)
    setEditing(false)
    void window.hub.browser.go(id, url)
  }
  const shownError = error ?? state?.error ?? null

  return (
    <div className="browser-tab" data-testid="browser-tab">
      <div className="browser-bar">
        <button className="btn small" aria-label="Back" disabled={!state?.canGoBack} onClick={() => void window.hub.browser.nav(id, 'back')}>
          ←
        </button>
        <button className="btn small" aria-label="Forward" disabled={!state?.canGoForward} onClick={() => void window.hub.browser.nav(id, 'forward')}>
          →
        </button>
        <button
          className="btn small"
          aria-label={state?.loading ? 'Stop' : 'Reload'}
          onClick={() => void window.hub.browser.nav(id, state?.loading ? 'stop' : 'reload')}
        >
          {state?.loading ? '✕' : '↻'}
        </button>
        <input
          className="browser-address"
          data-testid="browser-address"
          aria-label="Address"
          placeholder="Type an address, e.g. example.com"
          value={address}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go()}
        />
        <button className="btn small" disabled={!state?.url} title="Open in the system browser" onClick={() => void window.hub.browser.openExternal(id)}>
          Open in browser
        </button>
      </div>
      {shownError && <p className="error browser-error">{shownError}</p>}
      <div className="browser-view" ref={host} data-testid="browser-view" />
    </div>
  )
}
