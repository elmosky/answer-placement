import Link from 'next/link'
import type { PostSummary } from '@/lib/types'
import { Cover } from '@/components/blog/cover'

/** `lead` is the wide card at the top of the index; the rest are the grid. */
export function PostCard({ post, lead = false }: { post: PostSummary; lead?: boolean }) {
  return (
    <Link href={`/blog/${post.slug}`} className={`group block ${lead ? 'md:grid md:grid-cols-[3fr_2fr] md:items-center md:gap-10' : ''}`}>
      <div className="aspect-[2/1] overflow-hidden border" style={{ borderColor: 'var(--color-border)', borderRadius: 'var(--radius-lg)' }}>
        {post.featured_image ? (
          // eslint-disable-next-line @next/next/no-img-element -- covers can live on any host
          <img src={post.featured_image} alt={post.cover_alt || ''} className="h-full w-full object-cover" />
        ) : (
          <Cover branch={post.branch} slug={post.slug} alt={post.cover_alt} />
        )}
      </div>
      <div className={lead ? 'mt-5 md:mt-0' : 'mt-4'}>
        <h2 className={`font-bold leading-tight group-hover:underline underline-offset-4 ${lead ? 'text-2xl sm:text-3xl' : 'text-xl'}`}>
          {post.title}
        </h2>
        <p className="mt-2 leading-relaxed" style={{ color: 'var(--color-muted-foreground)' }}>{post.excerpt}</p>
        {post.read_time && (
          <p className="mt-3 text-sm" style={{ color: 'var(--color-muted-foreground)' }}>{post.read_time} min read</p>
        )}
      </div>
    </Link>
  )
}
