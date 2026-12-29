import { AUTHOR } from '@/lib/author'

export function Byline({ readTime }: { readTime: number }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      {/* eslint-disable-next-line @next/next/no-img-element -- Gravatar, kept in sync with the source */}
      <img src={AUTHOR.photo} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
      <div>
        <p className="font-semibold">By {AUTHOR.name}</p>
        <p style={{ color: 'var(--color-muted-foreground)' }}>{readTime} min read</p>
      </div>
    </div>
  )
}

export function AuthorBio() {
  return (
    <section className="mt-16 flex flex-col gap-5 border-t pt-10 sm:flex-row" style={{ borderColor: 'var(--color-border)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
      <img src={AUTHOR.photo} alt={AUTHOR.name} width={80} height={80} loading="lazy" className="h-20 w-20 shrink-0 rounded-full object-cover" />
      <div>
        <h2 className="text-lg font-bold">{AUTHOR.name}</h2>
        <p className="text-sm" style={{ color: 'var(--color-muted-foreground)' }}>{AUTHOR.role}</p>
        <p className="mt-3 leading-relaxed">{AUTHOR.bio}</p>
        <p className="mt-2 flex gap-5">
          {AUTHOR.links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener me" className="inline-flex min-h-10 items-center text-sm underline underline-offset-4">
              {l.label}
            </a>
          ))}
        </p>
      </div>
    </section>
  )
}
