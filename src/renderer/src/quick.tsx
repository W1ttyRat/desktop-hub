import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Project } from '@shared/ipc'
import './theme/themes.css'
import './hud/hud.css'
import { applyTheme } from './theme/themes'
import { watchAppearance } from './theme/appearance'

const LAST_KEY = 'quick.lastProject'

function lastProject(): string | null {
  try {
    return localStorage.getItem(LAST_KEY)
  } catch {
    return null
  }
}

/** Quick prompt: pick a project, type a task, Enter sends it to that project's session in the HUD. */
function Quick(): React.JSX.Element {
  const [projects, setProjects] = useState<Project[]>([])
  const [path, setPath] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)

  /** Each time the window is shown: fresh theme + project list, empty box, focus the task. */
  const reset = useCallback(() => {
    void window.hub.theme.get().then(applyTheme)
    void window.hub.projects.list().then((all) => {
      const list = all.filter((p) => !p.hidden && !p.missing)
      setProjects(list)
      setPath((cur) => {
        const want = cur || lastProject() || ''
        return list.some((p) => p.path === want) ? want : (list[0]?.path ?? '')
      })
    })
    setText('')
    setError(null)
    setBusy(false)
    area.current?.focus()
  }, [])

  useEffect(watchAppearance, [])

  useEffect(() => {
    reset()
    return window.hub.quick.onShown(() => {
      reset()
      setTimeout(() => area.current?.focus(), 30)
    })
  }, [reset])

  const send = (): void => {
    if (!path || !text.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      localStorage.setItem(LAST_KEY, path)
    } catch {
      /* optional */
    }
    window.hub.quick.submit({ path, text }).catch((e: unknown) => {
      setBusy(false)
      setError(e instanceof Error ? e.message : String(e))
    })
  }

  return (
    <div
      className="quick"
      onKeyDown={(e) => {
        if (e.key === 'Escape') window.hub.quick.hide()
      }}
    >
      <div className="quick-head">
        <span className="brand-mark" aria-hidden>
          ◆
        </span>
        <span className="quick-title">Quick prompt</span>
        <select aria-label="Project" value={path} onChange={(e) => setPath(e.target.value)}>
          {projects.map((p) => (
            <option key={p.path} value={p.path}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <textarea
        ref={area}
        autoFocus
        value={text}
        placeholder="What should Claude do here?  (Enter to send, Shift+Enter for a new line, Esc to close)"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
      />
      {error && <p className="error">{error}</p>}
      <div className="row">
        <span className="dim">Continues the open tab for the project, or starts a new session.</span>
        <button className="btn primary" disabled={!path || !text.trim() || busy} onClick={send}>
          {busy ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Quick />
  </StrictMode>
)
