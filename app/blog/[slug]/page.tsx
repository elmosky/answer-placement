import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { siteConfig } from '@/site.config'
import { getAllPosts, getPostBySlug } from '@/lib/data'
import { AUTHOR } from '@/lib/author'
import { HUB_SLUG } from '@/lib/places'
import { ArticleBody, headings } from '@/components/blog/article-body'
import { AuthorBio, Byline } from '@/components/blog/author'
import { Cover } from '@/components/blog/cover'

export const revalidate = 3600

type Props = { params: Promise<{ slug: string }> }

export async function generateStaticParams() {
  return (await getAllPosts()).map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const post = await getPostBySlug(slug)
  if (!post) return {}
  const image = post.og_image || post.featured_image
  // Leave `images` unset when there's no image, so the generated
  // opengraph-image.tsx card is used. Setting it, even to [], overrides the file.
  const images = image ? { images: [image] } : {}
  return {
    title: post.seo_title || post.title,
    description: post.meta_description || post.excerpt,
    alternates: { canonical: post.canonical_url ?? `${siteConfig.url}/blog/${post.slug}` },
    openGraph: {
      type: 'article',
      title: post.seo_title || post.title,
      description: post.meta_description || post.excerpt,
      ...images,
      publishedTime: post.published_at ?? post.created_at,
      authors: [post.author],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.seo_title || post.title,
      description: post.meta_description || post.excerpt,
      ...images,
    },
  }
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params
  const post = await getPostBySlug(slug)
  if (!post) notFound()

  const all = await getAllPosts()
  const live = new Set(all.map((p) => p.slug))
  // The rest of the series with the guide first, or the latest posts when there's no series.
  const others = all.filter((p) => p.slug !== post.slug)
  const inSeries = post.series ? others.filter((p) => p.series === post.series) : []
  const more = (inSeries.length ? inSeries : others.slice(0, 4)).sort(
    (a, b) => Number(b.slug === HUB_SLUG) - Number(a.slug === HUB_SLUG),
  )
  const toc = headings(post.body_html)
  const url = `${siteConfig.url}/blog/${post.slug}`

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': post.schema_type || 'Article',
        headline: post.title,
        description: post.meta_description || post.excerpt,
        image: post.featured_image || `${url}/opengraph-image`,
        datePublished: post.published_at ?? post.created_at,
        dateModified: post.updated_at,
        author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url, sameAs: AUTHOR.links.map((l) => l.href) },
        publisher: { '@type': 'Organization', name: 'Answer Placement', url: siteConfig.url },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Blog', item: `${siteConfig.url}/blog` },
          { '@type': 'ListItem', position: 2, name: post.title, item: url },
        ],
      },
    ],
  }

  return (
    <article className="mx-auto px-6 py-10 md:py-14" style={{ maxWidth: '50rem' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <Link href="/blog" className="inline-flex min-h-10 items-center text-sm font-medium hover:underline">
        All articles
      </Link>

      <h1 className="mt-4 text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">{post.title}</h1>
      <p className="mb-7 mt-5 text-lg leading-relaxed sm:text-xl" style={{ color: 'var(--color-muted-foreground)' }}>
        {post.excerpt}
      </p>
      {/* No visible date, same as Brew Content (Alex, 2026-11-23). It stays in the metadata for search. */}
      <Byline readTime={post.read_time ?? 5} />

      <div className="my-10 aspect-[2/1] overflow-hidden border" style={{ borderColor: 'var(--color-border)', borderRadius: 'var(--radius-lg)' }}>
        {post.featured_image ? (
          // eslint-disable-next-line @next/next/no-img-element -- covers can live on any host
          <img src={post.featured_image} alt={post.cover_alt || ''} className="h-full w-full object-cover" />
        ) : (
          <Cover branch={post.branch} slug={post.slug} alt={post.cover_alt} />
        )}
      </div>

      {toc.length >= 8 && (
        <nav aria-label="On this page" className="mb-10">
          <h2 className="text-lg font-bold">On this page</h2>
          <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
            {toc.map((h) => (
              <li key={h.id}>
                <a href={`#${h.id}`} className="inline-flex min-h-10 items-center py-1 leading-snug underline underline-offset-4" style={{ textDecorationColor: '#c9b6ea' }}>
                  {h.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <ArticleBody html={post.body_html} live={live} />

      <aside className="card mt-14 p-7 sm:p-9">
        <h2 className="text-2xl font-bold leading-tight">See what your own site is telling AI</h2>
        <p className="mb-6 mt-3 leading-relaxed" style={{ color: 'var(--color-muted-foreground)' }}>
          The report reads your homepage and key pages, scores them for search, AI answers and AI recommendations, and
          lists what to fix first.
        </p>
        <Link href="/audit" className="btn-primary">Get My Audit</Link>
      </aside>

      {more.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-bold">{inSeries.length ? 'The rest of this series' : 'Keep reading'}</h2>
          <ul className="mt-4 grid gap-x-10 gap-y-2 sm:grid-cols-2">
            {more.map((p) => (
              <li key={p.id}>
                <Link href={`/blog/${p.slug}`} className="inline-flex min-h-11 items-center py-1.5 font-medium leading-snug underline underline-offset-4" style={{ textDecorationColor: '#c9b6ea' }}>
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AuthorBio />
    </article>
  )
}
