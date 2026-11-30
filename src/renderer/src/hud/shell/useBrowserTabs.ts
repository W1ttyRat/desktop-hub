import { useCallback, useEffect, useState } from 'react'
import { normalizeBrowserUrl } from '@shared/tools/browser'

export interface BrowserTabInfo {
  id: string
  title: string
  /** First address; later navigation is tracked inside main. */
  url?: string
}

export interface BrowserTabs {
  tabs: BrowserTabInfo[]
  active: string | null
  setActive: (id: string | null) => void
  /** Opens a new tab (optionally at a URL; non-http(s) is ignored) and shows it. */
  open: (url?: string) => void
  close: (id: string) => void
}

/** Open browser tabs and which one is shown. Titles follow the page. The pages live in main. */
export function useBrowserTabs(): BrowserTabs {
  const [tabs, setTabs] = useState<BrowserTabInfo[]>([])
  const [active, setActive] = useState<string | null>(null)

  useEffect(
    () =>
      window.hub.browser.onState((s) => {
        const title = s.title || s.url.replace(/^https?:\/\//, '') || 'New tab'
        setTabs((t) => t.map((x) => (x.id === s.id && x.title !== title ? { ...x, title } : x)))
      }),
    []
  )

  const open = useCallback((url?: string) => {
    const clean = url ? (normalizeBrowserUrl(url) ?? undefined) : undefined
    const id = `b-${crypto.randomUUID()}`
    setTabs((t) => [...t, { id, title: clean ? clean.replace(/^https?:\/\//, '') : 'New tab', url: clean }])
    setActive(id)
  }, [])

  const close = useCallback((id: string) => {
    void window.hub.browser.close(id)
    setTabs((t) => t.filter((x) => x.id !== id))
    setActive((a) => (a === id ? null : a))
  }, [])

  return { tabs, active, setActive, open, close }
}
