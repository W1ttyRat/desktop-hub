import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'

interface Props {
  /** Pty id to display. */
  termId: string
  /** Called once the pane has measured itself and is ready to attach (start or re-attach the pty). */
  onReady: (cols: number, rows: number) => Promise<string | null>
  /** Interactive (shell) panes forward keystrokes; script panes are read-only except Ctrl+C. */
  interactive: boolean
  /** Take keyboard focus when mounted. */
  autoFocus?: boolean
}

const cssVar = (name: string, fallback: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

/** The active theme's token set, mapped onto xterm's palette. */
function themeFromTokens(): NonNullable<ConstructorParameters<typeof Terminal>[0]>['theme'] {
  const primary = cssVar('--primary', '#a56bff')
  const secondary = cssVar('--secondary', '#4dffc3')
  return {
    background: '#00000000',
    foreground: cssVar('--text', '#ece6ff'),
    cursor: secondary,
    cursorAccent: cssVar('--bg', '#07060d'),
    selectionBackground: cssVar('--glow', 'rgba(165,107,255,0.4)'),
    blue: primary,
    brightBlue: primary,
    cyan: secondary,
    brightCyan: secondary,
    magenta: primary,
    brightMagenta: primary,
    red: cssVar('--danger', '#ff5c7a'),
    brightRed: cssVar('--danger', '#ff5c7a'),
    brightBlack: cssVar('--text-dim', '#8f86ad')
  }
}

/** Code font and size from the appearance settings. */
const fontFromTokens = (): { fontFamily: string; fontSize: number } => ({
  fontFamily: cssVar('--code-font', "Consolas, 'Cascadia Mono', monospace"),
  fontSize: parseInt(cssVar('--code-size', '13'), 10) || 13
})

/** xterm.js view of one main-owned pty. Renderer only draws and forwards input; main owns the process. */
export function TerminalPane({ termId, onReady, interactive, autoFocus }: Props): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const readyRef = useRef(onReady)
  readyRef.current = onReady
  const focusRef = useRef(autoFocus)
  focusRef.current = autoFocus

  useEffect(() => {
    const el = host.current
    if (!el) return
    const term = new Terminal({
      ...fontFromTokens(),
      cursorBlink: interactive,
      allowTransparency: true,
      convertEol: !interactive,
      scrollback: 5000,
      theme: themeFromTokens()
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(el)
    fit.fit()
    if (focusRef.current) term.focus()

    let live = true
    // Output that arrives before the replay has been painted is queued, so order is kept.
    let queue: string[] | null = []
    const offData = window.hub.terminal.onEvent((e) => {
      if (e.kind !== 'data' || e.id !== termId) return
      if (queue) queue.push(e.data)
      else term.write(e.data)
    })
    // Keystrokes: shell gets everything; scripts only forward Ctrl+C (interrupt) so output stays untouched.
    const input = term.onData((d) => {
      if (interactive || d === '\x03') window.hub.terminal.write(termId, d)
    })
    const resize = term.onResize(({ cols, rows }) => window.hub.terminal.resize(termId, cols, rows))
    const refit = (): void => {
      try {
        fit.fit()
      } catch {
        /* element hidden */
      }
    }
    const observer = new ResizeObserver(refit)
    observer.observe(el)
    const themeObserver = new MutationObserver(() => {
      term.options.theme = themeFromTokens()
      const font = fontFromTokens()
      if (term.options.fontFamily === font.fontFamily && term.options.fontSize === font.fontSize) return
      Object.assign(term.options, font)
      refit()
    })
    // `style` carries the appearance variables (accent, code font and size).
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] })

    void readyRef.current(term.cols, term.rows).then((replay) => {
      if (!live) return
      if (replay) term.write(replay)
      queue?.forEach((d) => term.write(d))
      queue = null
      window.hub.terminal.resize(termId, term.cols, term.rows)
    })

    return () => {
      live = false
      offData()
      input.dispose()
      resize.dispose()
      observer.disconnect()
      themeObserver.disconnect()
      term.dispose()
    }
  }, [termId, interactive])

  return <div className="term-host" ref={host} data-testid="term-host" />
}
