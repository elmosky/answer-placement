/**
 * Turn finished article packages into blog posts. Nothing becomes public here.
 *
 *   node scripts/import-editorial-packages.mjs <package-dir>...                      # dry run
 *   node scripts/import-editorial-packages.mjs <package-dir>... --preview posts.json # read them locally
 *   doppler run -- node scripts/import-editorial-packages.mjs <package-dir>... --apply
 *
 * --preview writes a file for `BLOG_PREVIEW_FILE=posts.json npm run dev`, so an article can be
 * read in the real layout before it is approved. --apply inserts DRAFTS into the factory posts
 * table, refuses any package without Alex's approval tick, and skips slugs that already exist.
 *
 * A package is a work/answerplacement/<slug>/ folder in
 * ~/Documents/ChatGPT/B2B Content Brands (Brew, LT): 04-rewrite.md and 07-package.md.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const at = args.indexOf('--preview')
const previewFile = at === -1 ? null : args[at + 1]
const dirs = args.filter((a, i) => !a.startsWith('--') && !(at !== -1 && i === at + 1))
if (!dirs.length || (at !== -1 && !previewFile)) {
  console.error('usage: import-editorial-packages.mjs <package-dir>... [--preview file.json | --apply]')
  process.exit(1)
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fmt = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>')

/** Links (one level of brackets allowed in the address), bold and code. Bold may wrap a link. */
function inline(md) {
  const links = []
  const held = md.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (_m, label, href) => {
    const local = href.replace(/^https?:\/\/(www\.)?answerplacement\.com/, '') || '/'
    links.push(`<a href="${esc(local)}">${fmt(label)}</a>`)
    return `\u0000${links.length - 1}\u0000`
  })
  return fmt(held).replace(/\u0000(\d+)\u0000/g, (_m, i) => links[Number(i)])
}

function toHtml(md) {
  const lines = (block) => block.split('\n').map((l) => l.trim()).filter(Boolean)
  return md
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map((raw) => {
      const block = raw.trim()
      if (!block || block.startsWith('# ')) return '' // the H1 is the post title
      if (block.startsWith('### ')) return `<h3>${inline(block.slice(4))}</h3>`
      if (block.startsWith('## ')) return `<h2>${inline(block.slice(3))}</h2>`
      if (block.startsWith('> ')) return `<blockquote><p>${lines(block).map((l) => inline(l.replace(/^>\s?/, ''))).join('<br>')}</p></blockquote>`
      if (/^[-*] /.test(block)) return `<ul>${lines(block).map((l) => `<li><p>${inline(l.replace(/^[-*] /, ''))}</p></li>`).join('')}</ul>`
      if (/^\d+\. /.test(block)) return `<ol>${lines(block).map((l) => `<li><p>${inline(l.replace(/^\d+\. /, ''))}</p></li>`).join('')}</ol>`
      if (block.startsWith('|')) {
        const rows = lines(block).map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim())))
        const [head, , ...body] = rows
        return `<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      }
      return `<p>${inline(block.replace(/\n/g, ' '))}</p>`
    })
    .filter(Boolean)
    .join('\n')
}

const rows = dirs.map((dir) => {
  const pkg = readFileSync(join(dir, '07-package.md'), 'utf8')
  const field = (name, fallback) => {
    const value = new RegExp(`^${name}:[ \\t]*(.+)$`, 'm').exec(pkg)?.[1].trim()
    if (!value && fallback === undefined) throw new Error(`${dir}: 07-package.md has no ${name}:`)
    return value ?? fallback
  }
  const body_html = toHtml(readFileSync(join(dir, '04-rewrite.md'), 'utf8'))
  const words = body_html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length
  const description = field('Description')
  const tags = field('Tags', '').split(' | ').map((t) => t.trim()).filter(Boolean)
  return {
    approved: pkg.includes('Alex approval: [x]'),
    words,
    row: {
      slug: field('Slug'), title: field('Title'), status: 'draft', category: field('Category', 'AI visibility'),
      excerpt: description, meta_description: description, body_html,
      read_time: Math.max(1, Math.round(words / 230)), tags, is_featured: tags.includes('branch:all'),
      canonical_url: `https://answerplacement.com/blog/${field('Slug')}`,
    },
  }
})

for (const { row, words, approved } of rows)
  console.log(`${row.slug.padEnd(50)} ${String(words).padStart(5)} words  meta ${row.meta_description.length}  ${approved ? 'approved' : 'NOT approved'}`)

if (previewFile) {
  const now = '2026-01-01T00:00:00Z'
  writeFileSync(previewFile, JSON.stringify(rows.map(({ row }) => ({ ...row, id: row.slug, created_at: now, updated_at: now, published_at: null, featured_image: null }))))
  console.log(`\nWrote ${rows.length} posts to ${previewFile}. Read them with BLOG_PREVIEW_FILE=${previewFile} npm run dev`)
} else if (!apply) {
  console.log('\nDry run. Use --preview to read them locally, or --apply to insert approved ones as drafts.')
} else {
  const waiting = rows.filter((r) => !r.approved)
  if (waiting.length) {
    console.error(`\nNothing inserted. Waiting on Alex's approval: ${waiting.map((r) => r.row.slug).join(', ')}`)
    process.exit(1)
  }
  const { createFactoryClient } = await import('@elmosky/factory-db')
  const db = await createFactoryClient({ siteSlug: 'answerplacement' })
  const { data: existing } = await db.from('posts').selectOwn('slug')
  const have = new Set(existing.map((r) => r.slug))
  const fresh = rows.map((r) => r.row).filter((r) => !have.has(r.slug))
  if (fresh.length) await db.from('posts').insert(fresh)
  console.log(`\ninserted ${fresh.length} drafts, skipped ${rows.length - fresh.length} already present`)
}
