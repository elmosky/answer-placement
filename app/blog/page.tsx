import type { Metadata } from 'next'
import { getAllPosts } from '@/lib/data'
import { PostCard } from '@/components/post-card'

export const revalidate = 3600

const DESCRIPTION = 'Plain guides to getting your business found in search, cited in AI answers and recommended by AI tools.'

export const metadata: Metadata = {
  title: 'Blog',
  description: DESCRIPTION,
  alternates: { canonical: '/blog' },
}

export default async function BlogIndexPage() {
  const posts = await getAllPosts()
  const lead = posts.find((p) => p.is_featured) ?? posts[0]

  return (
    <div className="mx-auto px-6 py-12 md:py-16" style={{ maxWidth: 'var(--container)' }}>
      <header className="mb-10 max-w-2xl">
        <h1 className="mb-3 text-4xl font-bold tracking-tight sm:text-5xl">Blog</h1>
        <p className="text-lg leading-relaxed" style={{ color: 'var(--color-muted-foreground)' }}>{DESCRIPTION}</p>
      </header>

      {!lead ? (
        <p style={{ color: 'var(--color-muted-foreground)' }}>No posts yet. Check back soon.</p>
      ) : (
        <>
          <PostCard post={lead} lead />
          <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2">
            {posts.filter((p) => p !== lead).map((post) => <PostCard key={post.id} post={post} />)}
          </div>
        </>
      )}
    </div>
  )
}
