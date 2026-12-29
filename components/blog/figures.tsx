import Link from 'next/link'
import { BRANCHES } from '@/lib/places'

export const FIGURE_KINDS = ['places-map', 'own-site-share', 'software-sources'] as const
export type FigureKind = (typeof FIGURE_KINDS)[number]

/** All 36 places in their groups. A group links to its article once that article is live. */
function PlacesMap({ live }: { live: Set<string> }) {
  return (
    <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
      {BRANCHES.map((b) => (
        <div key={b.key} className="border-l-4 pl-4" style={{ borderColor: b.color }}>
          <p className="font-bold" style={{ fontFamily: 'var(--font-heading)' }}>
            {b.slug && live.has(b.slug) ? (
              <Link href={`/blog/${b.slug}`} className="inline-flex min-h-10 items-center underline underline-offset-4">
                {b.name}
              </Link>
            ) : (
              b.name
            )}{' '}
            <span className="font-medium" style={{ color: 'var(--color-muted-foreground)' }}>({b.places.length})</span>
          </p>
          <p className="mt-1 text-[0.95rem] leading-relaxed" style={{ color: 'var(--color-muted-foreground)' }}>
            {b.places.join(', ')}
          </p>
        </div>
      ))}
    </div>
  )
}

function Bars({ rows, max }: { rows: [string, number][]; max: number }) {
  return (
    <dl className="grid gap-4">
      {rows.map(([label, value], i) => (
        <div key={label}>
          <div className="flex items-baseline justify-between gap-4 text-[0.95rem]">
            <dt>{label}</dt>
            <dd className="font-bold tabular-nums">{value}%</dd>
          </div>
          <div
            className="mt-1.5 h-3 rounded-full"
            style={{ width: `${(value / max) * 100}%`, background: i === 0 ? '#a855f7' : '#d9c8f2' }}
          />
        </div>
      ))}
    </dl>
  )
}

export function Figure({ kind, caption, live }: { kind: FigureKind; caption: string; live: Set<string> }) {
  return (
    <figure className="card my-10 p-6 sm:p-8">
      {kind === 'places-map' && <PlacesMap live={live} />}
      {/* Local Falcon, State of Local AI Search, November 2026: own-website share of cited sources. */}
      {kind === 'own-site-share' && (
        <Bars max={100} rows={[['Gemini', 73], ['Google AI Overviews', 53], ['Google AI Mode', 35], ['ChatGPT', 20]]} />
      )}
      {/* SEOmator, December 2026: share of ChatGPT answers to B2B software buying questions citing each kind. */}
      {kind === 'software-sources' && (
        <Bars max={100} rows={[['Another software company', 52.8], ['Review sites', 4.6], ['Publishers and media', 4.6], ['Forums and communities', 0.1]]} />
      )}
      {caption && (
        <figcaption className="mt-6 text-sm leading-relaxed" style={{ color: 'var(--color-muted-foreground)' }}>
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
