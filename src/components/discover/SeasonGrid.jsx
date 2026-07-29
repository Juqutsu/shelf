import { SectionHead } from '../ui/SectionHead.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { bestTitle } from '../../lib/types.js'

/**
 * The season as a dense grid of covers. Nothing is ranked here — a season is a
 * set, not an order — so every cover is the same size and the only type on show
 * is the title beneath it.
 */
export function SeasonGrid({ strand, label, onPick }) {
  const shown = strand.media.slice(0, 12)
  const rest = Math.max(strand.media.length - shown.length, 0)

  return (
    <section>
      <SectionHead
        label={`Season · ${label}`}
        count={strand.status === 'ready' ? strand.media.length : undefined}
      />

      {strand.status === 'loading' && (
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-[2/3] w-full rounded-card" />
          ))}
        </div>
      )}

      {strand.status === 'error' && (
        <p className="py-6 text-sm text-ink-muted">
          The season didn&apos;t load.{' '}
          <button onClick={strand.retry} className="font-semibold text-riso-text underline">
            Try again
          </button>
        </p>
      )}

      {strand.status === 'ready' && (
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {shown.map((media) => (
            <button
              key={media.id}
              onClick={() => onPick(media)}
              className="group text-left"
              title={bestTitle(media.title)}
            >
              <img
                src={media.coverImage?.large}
                alt=""
                loading="lazy"
                className="aspect-[2/3] w-full rounded-card object-cover shadow-vol ring-1 ring-rule/15 transition-shadow group-hover:shadow-vol-lift"
              />
              <span className="mt-1.5 block truncate text-[11px] font-semibold text-ink">
                {bestTitle(media.title)}
              </span>
            </button>
          ))}
          {rest > 0 && (
            <span className="tabular flex aspect-[2/3] items-center justify-center rounded-card border border-dashed border-rule/25 text-xs text-ink-muted">
              +{rest}
            </span>
          )}
        </div>
      )}
    </section>
  )
}
