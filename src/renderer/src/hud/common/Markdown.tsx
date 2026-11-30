import { useMemo } from 'react'
import DOMPurify from 'dompurify'
import { Marked } from 'marked'
import { isBrowsableUrl } from '@shared/tools/browser'

// Raw HTML in Claude's Markdown is turned into literal text, never parsed.
const md = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    html: ({ text }) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }
})

// Links never navigate the HUD; the main process opens http(s) ones in the default browser (setWindowOpenHandler).
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noreferrer noopener')
  }
})

const SANITIZE = {
  ALLOWED_URI_REGEXP: /^https?:/i,
  FORBID_TAGS: ['style', 'form', 'input', 'button', 'img', 'iframe', 'svg', 'math'],
  FORBID_ATTR: ['style']
}

export function renderMarkdown(src: string): string {
  return DOMPurify.sanitize(md.parse(src, { async: false }), SANITIZE)
}

const LINKS_KEY = 'hub.linksInBrowser'
export const linksInBrowser = (): boolean => {
  try {
    return localStorage.getItem(LINKS_KEY) === '1'
  } catch {
    return false
  }
}
export const setLinksInBrowser = (on: boolean): void => {
  try {
    localStorage.setItem(LINKS_KEY, on ? '1' : '0')
  } catch {
    /* storage unavailable: setting just stays off */
  }
}

export function Markdown({ text }: { text: string }): React.JSX.Element {
  const html = useMemo(() => renderMarkdown(text), [text])
  // Optional: http(s) links in replies open in the hub's browser tab instead of the system browser.
  const onClick = (e: React.MouseEvent): void => {
    if (!linksInBrowser()) return
    const a = (e.target as HTMLElement).closest('a')
    const href = a?.getAttribute('href')
    if (!href || !isBrowsableUrl(href)) return
    e.preventDefault()
    window.dispatchEvent(new CustomEvent('hub:open-browser', { detail: href }))
  }
  return <div className="md" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
}
