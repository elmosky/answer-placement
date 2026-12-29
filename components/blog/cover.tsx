import { BRANCHES } from '@/lib/places'

/**
 * Cover art: one square for each of the 36 places, with the article's own group lit.
 * The guide lights all of them. Posts outside the series light a stable handful.
 */
export function Cover({ branch, slug, alt }: { branch?: string; slug: string; alt?: string }) {
  const cells = BRANCHES.flatMap((b) => b.places.map(() => b))
  const seed = [...slug].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7)
  const lit = (i: number) =>
    branch === 'all' ? true : branch ? cells[i].key === branch : (i * 7 + seed) % 6 === 0
  return (
    <svg
      viewBox="0 0 1200 600"
      role="img"
      aria-label={alt || 'Thirty-six squares, some of them lit'}
      className="block w-full h-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="1200" height="600" fill="#f7f4fb" />
      {cells.map((b, i) => {
        const x = 132 + (i % 9) * 106
        const y = 94 + Math.floor(i / 9) * 106
        return (
          <rect
            key={i} x={x} y={y} width="88" height="88" rx="20"
            fill={lit(i) ? b.color : '#ffffff'}
            stroke={lit(i) ? b.color : '#e4deee'} strokeWidth="2"
          />
        )
      })}
    </svg>
  )
}
