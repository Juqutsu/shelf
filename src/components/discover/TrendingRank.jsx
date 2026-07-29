import { SectionHead } from '../ui/SectionHead.jsx'
import { RankedList } from '../ui/RankedList.jsx'

/**
 * Trending as a ranked list rather than a row of covers. The rank is the
 * information here, so it is set as type — mono, riso, tabular — and the covers
 * stay out of it. This is also the fastest thing on the page: no images to wait
 * for, which is why it is the strand fetched first.
 *
 * One column, not two: this sits in half a grid on Discover and has the width
 * of a column already.
 */
export function TrendingRank({ strand, onPick }) {
  return (
    <section>
      <SectionHead label="Trending now" />

      {strand.status === 'loading' && <RankedList className="mt-2" loading={6} />}

      {strand.status === 'error' && (
        <p className="py-6 text-sm text-ink-muted">
          Trending didn&apos;t load.{' '}
          <button onClick={strand.retry} className="font-semibold text-riso-text underline">
            Try again
          </button>
        </p>
      )}

      {strand.status === 'ready' && (
        <RankedList className="mt-2" media={strand.media.slice(0, 8)} onPick={onPick} />
      )}
    </section>
  )
}
