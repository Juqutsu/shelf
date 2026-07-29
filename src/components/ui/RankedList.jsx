import { Skeleton } from './Skeleton.jsx'
import { bestTitle, deriveType, TYPES } from '../../lib/types.js'

/**
 * An ordered list set as type: mono rank in the second ink, title, format, and
 * the score if the catalogue has one. No covers.
 *
 * This markup existed three times — Discover's trending strand, the Top 100
 * list page, and nowhere in Browse, which is the bug. All three now print from
 * here, so an ordered section looks the same wherever it appears.
 *
 * Two columns are for the wide containers. Reading order runs down each column
 * and then across, which is what CSS columns do and what a ranked list wants;
 * a grid would run across first and scramble the sequence.
 */
export function RankedList({ media = [], onPick, columns = 1, loading = 0, className = '' }) {
  // Rows are flex, and a column break through one would split a rank off its
  // title, so every row refuses to break regardless of column count.
  const row = 'break-inside-avoid border-b border-rule/10'
  const split = columns === 2 ? 'sm:columns-2 sm:gap-x-10' : ''

  if (loading > 0) {
    return (
      <ul className={`${split} ${className}`}>
        {Array.from({ length: loading }, (_, i) => (
          <li key={i} className={`${row} flex items-center gap-3 py-2.5`}>
            <Skeleton className="h-4 w-8 shrink-0" />
            <Skeleton className="h-3.5 flex-1" />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <ol className={`${split} ${className}`}>
      {media.map((item, i) => (
        <li key={item.id} className={row}>
          <button
            onClick={() => onPick(item)}
            className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-rule/[0.04]"
          >
            {/* w-8 holds three digits of Space Mono at this size, so the
                titles stay aligned all the way to rank 100. */}
            <span className="tabular w-8 shrink-0 text-base font-bold text-riso-text">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink">
                {bestTitle(item.title)}
              </span>
              <span className="block text-[11px] text-ink-muted">
                {TYPES[deriveType(item)].label}
              </span>
            </span>
            {item.averageScore != null && (
              <span className="tabular shrink-0 text-xs font-bold text-blue">
                {item.averageScore}
              </span>
            )}
          </button>
        </li>
      ))}
    </ol>
  )
}
