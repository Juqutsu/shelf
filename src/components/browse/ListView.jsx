import { findSection } from './sections.js'
import { useMediaList } from './useMediaList.js'
import { ListFilters } from './ListFilters.jsx'
import { VolumeCard } from './VolumeCard.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { bestTitle, deriveType, TYPES } from '../../lib/types.js'

/**
 * One section, all of it. Every section reaches this page; they differ only in
 * sort and a few fixed arguments, both of which the registry already holds.
 *
 * Top 100 is the one that lays out differently: a hundred covers is a hundred
 * images and no hierarchy, so `listLayout: 'rank'` sets it as type instead.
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

  return (
    <div className="mx-auto max-w-[92rem]">
      <button
        onClick={() => onNavigate({ name: 'browse', params: { tab } })}
        className="eyebrow mt-6 hover:text-riso-text"
      >
        ← Browse
      </button>

      <header className="relative pb-1 pt-3">
        <span
          aria-hidden
          className="screentone tone-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-36"
        />
        <p className="eyebrow">
          {tab} · sorted by {section.sort.replace('_DESC', '').toLowerCase()}
        </p>
        <h1 className="fs-xwide mt-3 text-[clamp(2rem,5vw,3.2rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.035em] text-ink">
          {section.label}
        </h1>
        <span aria-hidden className="mt-5 block h-[3px] w-24 bg-riso" />
      </header>

      <ListFilters tab={tab} filters={filters} onChange={setFilters} />

      {status === 'loading' && (
        <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-6">
          {Array.from({ length: 18 }, (_, i) => (
            <Skeleton key={i} className="aspect-[2/3] w-full rounded-card" />
          ))}
        </div>
      )}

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
        (section.listLayout === 'rank' ? (
          <ol className="mt-6">
            {media.map((item, i) => (
              <li key={item.id} className="border-b border-rule/10">
                <button
                  onClick={() => onPick(item)}
                  className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-rule/[0.04]"
                >
                  <span className="tabular w-8 shrink-0 text-base font-bold text-riso-text">
                    {i + 1}
                  </span>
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
        ) : (
          <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-6">
            {media.map((item, i) => (
              <VolumeCard
                key={item.id}
                media={item}
                rank={section.ranked ? i + 1 : undefined}
                onPick={onPick}
              />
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
              That page didn&apos;t load — try again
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
