import { motion } from 'framer-motion'
import { Check, RotateCw } from 'lucide-react'
import { deriveType, bestTitle } from '../lib/types.js'
import { TypeBadge, ScoreBadge } from './ui/Badge.jsx'
import { SearchSkeleton } from './ui/Skeleton.jsx'
import { useLibrary } from '../context/LibraryContext.jsx'

/**
 * The result list. Each row is a candidate volume; picking one opens its sheet.
 * Anything already shelved says so, so you can't add a duplicate by accident.
 */
export function SearchResults({ results, loading, error, onRetry, onPick }) {
  const { hasEntry } = useLibrary()

  if (loading) return <SearchSkeleton count={5} />

  if (error) {
    return (
      <div className="p-7 text-center">
        <p className="text-sm font-semibold text-riso-text">{error}</p>
        <button onClick={onRetry} className="btn-plain mx-auto mt-4 text-sm">
          <RotateCw className="h-4 w-4" /> Try again
        </button>
      </div>
    )
  }

  if (results.length === 0) {
    return (
      <p className="px-6 py-10 text-center text-sm text-ink-muted">
        Nothing found. Try the romaji title, or a shorter part of the name.
      </p>
    )
  }

  return (
    <ul className="max-h-[65vh] overflow-y-auto">
      {results.map((media, i) => {
        const typeKey = deriveType(media)
        const year = media.seasonYear || media.startDate?.year
        const inLib = hasEntry(media.id)
        return (
          <motion.li
            key={media.id}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i * 0.022, 0.25), duration: 0.22 }}
            className="border-b border-rule/10 last:border-0"
          >
            <button
              onClick={() => onPick(media)}
              className="flex w-full items-center gap-3 p-2.5 text-left transition hover:bg-rule/[0.05]"
            >
              <img
                src={media.coverImage?.large || media.coverImage?.extraLarge}
                alt=""
                loading="lazy"
                className="h-[68px] w-[46px] shrink-0 object-cover shadow-vol"
              />
              <div className="min-w-0 flex-1">
                <p className="fs-narrow truncate text-[15px] font-bold text-ink">
                  {bestTitle(media.title)}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <TypeBadge typeKey={typeKey} />
                  {year ? <span className="tabular text-[11px] text-ink-muted">{year}</span> : null}
                  <ScoreBadge score={media.averageScore} />
                </div>
              </div>
              {inLib && (
                <span className="fs-narrow flex shrink-0 items-center gap-1 pr-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--st-COMPLETED)]">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} /> On shelf
                </span>
              )}
            </button>
          </motion.li>
        )
      })}
    </ul>
  )
}
