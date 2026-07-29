import { SectionHead } from '../ui/SectionHead.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { bestTitle, deriveType, TYPES } from '../../lib/types.js'

/**
 * Trending as a ranked list rather than a row of covers. The rank is the
 * information here, so it is set as type — mono, riso, tabular — and the covers
 * stay out of it. This is also the fastest thing on the page: no images to wait
 * for, which is why it is the strand fetched first.
 */
export function TrendingRank({ strand, onPick }) {
  return (
    <section>
      <SectionHead label="Trending now" />

      {strand.status === 'loading' && (
        <ul className="mt-2">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 border-b border-rule/10 py-2.5">
              <Skeleton className="h-4 w-6 shrink-0" />
              <Skeleton className="h-3.5 flex-1" />
            </li>
          ))}
        </ul>
      )}

      {strand.status === 'error' && (
        <p className="py-6 text-sm text-ink-muted">
          Trending didn&apos;t load.{' '}
          <button onClick={strand.retry} className="font-semibold text-riso-text underline">
            Try again
          </button>
        </p>
      )}

      {strand.status === 'ready' && (
        <ol className="mt-2">
          {strand.media.slice(0, 8).map((media, i) => {
            const typeKey = deriveType(media)
            return (
              <li key={media.id} className="border-b border-rule/10">
                <button
                  onClick={() => onPick(media)}
                  className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-rule/[0.04]"
                >
                  <span className="tabular w-6 shrink-0 text-base font-bold text-riso-text">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {bestTitle(media.title)}
                    </span>
                    <span className="block text-[11px] text-ink-muted">
                      {TYPES[typeKey].label}
                    </span>
                  </span>
                  {media.averageScore != null && (
                    <span className="tabular shrink-0 text-xs font-bold text-blue">
                      {media.averageScore}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
