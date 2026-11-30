import { Marked } from 'marked'
import { useMemo } from 'react'

const CURSOR_MARKER = '\uE000'
const CURSOR_HTML = '<span class="ai-cursor" aria-hidden="true"></span>'

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => ESCAPES[char])

const SAFE_HREF = /^(https?:|mailto:)/i

// Private instance: @tiptap/markdown registers extensions on the global marked, changing token types.
const markdown = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html({ text }) {
      return escapeHtml(text)
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens)
      if (!SAFE_HREF.test(href)) return text
      const titleAttribute = title ? ` title="${escapeHtml(title)}"` : ''
      return `<a href="${escapeHtml(href)}"${titleAttribute} target="_blank" rel="noreferrer">${text}</a>`
    }
  }
})

export function AIMarkdown({
  content,
  cursor = false
}: {
  content: string
  cursor?: boolean
}): React.JSX.Element {
  const html = useMemo(() => {
    const source = cursor ? `${content.trimEnd()}${CURSOR_MARKER}` : content
    const rendered = markdown.parse(source, { async: false })
    return cursor ? rendered.replaceAll(CURSOR_MARKER, CURSOR_HTML) : rendered
  }, [content, cursor])

  return <div className="ai-markdown" dangerouslySetInnerHTML={{ __html: html }} />
}
