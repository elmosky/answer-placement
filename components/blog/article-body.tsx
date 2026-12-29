import { FIGURE_KINDS, Figure, type FigureKind } from './figures'

/**
 * Renders the HTML written in /admin. Conventions, each its own paragraph:
 *   - `[figure:places-map] Caption` places that figure (kinds: FIGURE_KINDS)
 * Tables scroll inside their own box on phones, and outside links open in a new tab.
 * Links to a post that isn't live yet (scheduled or draft) stay hidden, so a series can go out one
 * article at a time. They appear when the page next rebuilds after that post's date.
 * The HTML comes only from allowlisted admins; it is reshaped here, not sanitized.
 */
const FIGURE = /<p>\s*\[figure:([a-z-]+)\]\s*([\s\S]*?)<\/p>/g
const SITE = /^https?:\/\/(www\.)?answerplacement\.com/

const text = (html: string) =>
  html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim()

const idFor = (heading: string) =>
  text(heading).toLowerCase().replace(/['’"“”]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function headings(html: string) {
  return [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => ({ id: idFor(m[1]), label: text(m[1]) }))
}

export function prepare(html: string, live: Set<string>) {
  return html
    // A sentence that is only a pointer to an unpublished post goes away; a link inside a sentence keeps its words.
    .replace(/(<p>|[.?!] )?<a\b[^>]*href="([^"]*)"[^>]*>((?:(?!<\/a>)[\s\S])*)<\/a>(\.(?=<\/p>))?/g,
      (all, before: string | undefined, href: string, label: string, end: string | undefined) => {
        const slug = /^\/blog\/([^/?#]+)/.exec(href.replace(SITE, ''))?.[1]
        if (!slug || live.has(slug)) return all
        return before && end ? before.trimEnd() : `${before ?? ''}${label}${end ?? ''}`
      })
    .replace(/<p>\s*<\/p>/g, '')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/g, (_m, inner) => `<h2 id="${idFor(inner)}">${inner}</h2>`)
    .replace(/<table[\s\S]*?<\/table>/g, (t) => `<div class="table-scroll" tabindex="0" role="region" aria-label="Table">${t}</div>`)
    .replace(/<a\b([^>]*)>/g, (_m, attrs: string) => {
      const href = /href="([^"]*)"/.exec(attrs)?.[1] ?? ''
      return /^https?:/.test(href) && !SITE.test(href)
        ? `<a href="${href}" target="_blank" rel="noopener">`
        : `<a href="${href.replace(SITE, '') || '/'}">`
    })
}

export function ArticleBody({ html, live }: { html: string; live: Set<string> }) {
  const ready = prepare(html, live)
  const parts: React.ReactNode[] = []
  const prose = (chunk: string) =>
    chunk.trim() && parts.push(<div key={parts.length} className="article-body" dangerouslySetInnerHTML={{ __html: chunk }} />)
  let cursor = 0
  for (const m of ready.matchAll(FIGURE)) {
    // An unknown kind stays visible as text, so a typo shows up on the page.
    if (!(FIGURE_KINDS as readonly string[]).includes(m[1])) continue
    prose(ready.slice(cursor, m.index))
    parts.push(<Figure key={parts.length} kind={m[1] as FigureKind} caption={text(m[2])} live={live} />)
    cursor = m.index + m[0].length
  }
  prose(ready.slice(cursor))
  return <>{parts}</>
}
