import { useMemo } from 'react'
import DOMPurify from 'dompurify'
import { Marked } from 'marked'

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

export function Markdown({ text }: { text: string }): React.JSX.Element {
  const html = useMemo(() => renderMarkdown(text), [text])
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
}
