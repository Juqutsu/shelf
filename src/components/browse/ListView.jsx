import { findSection, sortLabel } from './sections.js'
import { useMediaList } from './useMediaList.js'
import { ListFilters } from './ListFilters.jsx'
import { VolumeCard } from './VolumeCard.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { PageHead } from '../ui/PageHead.jsx'
import { RankedList } from '../ui/RankedList.jsx'

/**
 * One section, all of it. Every section reaches this page; they differ only in
 * sort and a few fixed arguments, both of which the registry already holds.
 *
 * The ordered sections lay out differently: a hundred covers is a hundred
 * images and no hierarchy, so `display: 'rank'` sets them as type instead. The
 * page reads the same field the overview does, so a section cannot be a list in
 * one place and a wall in the other.
 */
export function ListView({ tab, section: sectionKey, filters, onPick, onNavigate }) {
  const section = findSection(tab, sectionKey)
  const { media, status, hasNextPage, total, loadMore, retry } = useMediaList({ tab, section, filters })

  if (!section) {
    return (
      <p className="py-16 text-sm text-ink-muted">
        No such section.{' '}
        <button
          onClick={() => onNavigate({ name: 'browse', params: { tab } })}
          className="font-semibold text-riso-text underline"
        >
          Back to Browse
        </button>
      </p>
    )
  }

  const setFilters = (next) =>
    onNavigate({ name: 'list', params: { tab, section: sectionKey }, query: next })

  // The count arrives with the first page, so until then the kicker states the
  // sort on its own rather than printing a zero and correcting itself.
  const sorted = `sorted by ${sortLabel(section.sort)}`
  const kicker = total ? `${total} titles, ${sorted}` : sorted

  return (
    <div className="mx-auto max-w-[92rem]">
      <PageHead
        className="pb-1"
        above={
          <button
            onClick={() => onNavigate({ name: 'browse', params: { tab } })}
            className="eyebrow hover:text-riso-text"
          >
            ← Browse
          </button>
        }
        kicker={kicker}
        title={section.label}
      />

      <ListFilters tab={tab} filters={filters} onChange={setFilters} />

      {/* The skeleton has to be the shape of what is coming, so it branches on
          the same field the result does. */}
      {status === 'loading' &&
        (section.display === 'rank' ? (
          <RankedList className="mt-6" columns={2} loading={12} />
        ) : (
          <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-6">
            {Array.from({ length: 18 }, (_, i) => (
              <Skeleton key={i} className="aspect-[2/3] w-full rounded-card" />
            ))}
          </div>
        ))}

      {status === 'error' && (
        <p className="py-16 text-sm text-ink-muted">
          That didn&apos;t load.{' '}
          <button onClick={retry} className="font-semibold text-riso-text underline">
            Try again
          </button>
        </p>
      )}

      {media.length === 0 && status === 'ready' && (
        <p className="py-16 text-sm text-ink-muted">
          Nothing matches these filters.{' '}
          <button onClick={() => setFilters({})} className="font-semibold text-riso-text underline">
            Clear them
          </button>
        </p>
      )}

      {media.length > 0 &&
        (section.display === 'rank' ? (
          <RankedList className="mt-6" media={media} columns={2} onPick={onPick} />
        ) : (
          <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-6">
            {media.map((item) => (
              <VolumeCard key={item.id} media={item} onPick={onPick} />
            ))}
          </div>
        ))}

      {media.length > 0 && (
        <div className="mt-10 flex flex-col items-center gap-2.5">
          {hasNextPage && status !== 'errorMore' && (
            <button onClick={loadMore} className="btn-riso" disabled={status === 'loadingMore'}>
              {status === 'loadingMore' ? 'Loading…' : 'Load more'}
            </button>
          )}
          {status === 'errorMore' && (
            <button onClick={retry} className="text-sm font-semibold text-riso-text underline">
              That page didn&apos;t load. Try again.
            </button>
          )}
          <span className="tabular text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            {media.length} of {total}
          </span>
        </div>
      )}
    </div>
  )
}
