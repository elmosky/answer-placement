import 'server-only'
import { cache } from 'react'
import { db } from '@/lib/db'
import { AUTHOR } from '@/lib/author'
import type { PostSummary, Post } from '@/lib/types'

const POST_FIELDS =
  'id, title, slug, excerpt, category, featured_image, created_at, updated_at, published_at, read_time, status, tags, is_featured'

/**
 * Series, branch and cover alt text ride in tags as "key:value", because the factory posts
 * table has no columns for them (same convention as Brew Content's lib/blog.ts). The admin's
 * tag box splits on commas, so an unkeyed tag after a keyed one is stitched back on.
 */
function withTags<T extends { tags: string[] | null }>(row: T) {
  const keyed: Record<string, string> = {}
  let last: string | null = null
  for (const tag of row.tags ?? []) {
    const match = /^(series|branch|alt):(.*)$/.exec(tag)
    if (match) keyed[(last = match[1])] = match[2].trim()
    else if (last) keyed[last] += `, ${tag.trim()}`
  }
  return { ...row, series: keyed.series, branch: keyed.branch, cover_alt: keyed.alt }
}

/**
 * Local review, ignored in production builds so it can never put a draft on answerplacement.com:
 *   BLOG_PREVIEW_DRAFTS=1 npm run dev         drafts and scheduled posts from the database
 *   BLOG_PREVIEW_FILE=posts.json npm run dev  unapproved packages, written by
 *                                             scripts/import-editorial-packages.mjs --preview
 */
const DEV = process.env.NODE_ENV !== 'production'
const PREVIEW = DEV && process.env.BLOG_PREVIEW_DRAFTS === '1'

async function previewFile(): Promise<Post[] | null> {
  if (!DEV || !process.env.BLOG_PREVIEW_FILE) return null
  const { readFile } = await import('node:fs/promises')
  return JSON.parse(await readFile(process.env.BLOG_PREVIEW_FILE, 'utf8'))
}

/**
 * A post is live when it is published AND its date has arrived. Same rule as
 * the other factory sites. No try/catch: the factory client throws on a
 * database error, so an outage fails the render and Next keeps serving the last
 * good page, instead of caching "No posts yet" (which hid the paused-database
 * outage here for six weeks, 2026-09-25 to 2026-11-11).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabase builder generics overflow tsc here
function live(q: any) {
  if (PREVIEW) return q
  return q
    .eq('status', 'published')
    .not('published_at', 'is', null)
    .lte('published_at', new Date().toISOString())
}

export const getAllPosts = cache(async (): Promise<PostSummary[]> => {
  const local = await previewFile()
  if (local) return local.map(withTags)
  const client = await db()
  const { data } = await live(client.from('posts').selectOwn(POST_FIELDS))
    .order('published_at', { ascending: false, nullsFirst: true })
    .order('slug')
  return ((data ?? []) as PostSummary[]).map(withTags)
})

// One read per render, shared by generateMetadata and the page. Two separate reads race,
// whichever answers first is written first, and the reshuffled page is billed as an ISR
// write on every rebuild (15 of 20 rebuilds before, 1 of 20 after on polyphenolguide).
export const getPostBySlug = cache(async (slug: string): Promise<Post | null> => {
  const local = await previewFile()
  if (local) {
    const post = local.find((p) => p.slug === slug)
    return post ? withTags({ ...post, author: AUTHOR.name }) : null
  }
  const client = await db()
  const { data } = await live(client.from('posts').selectOwn('*').eq('slug', slug)).maybeSingle()
  // The factory posts table has author_id, not an author name; every post here has one author.
  return data ? withTags({ ...data, author: AUTHOR.name } as Post) : null
})
