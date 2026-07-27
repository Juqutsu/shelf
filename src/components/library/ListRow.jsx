import { forwardRef } from 'react'
import { motion } from 'framer-motion'
import { Plus, Minus, Star } from 'lucide-react'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { statusInk, statusLabel, unitNoun } from '../../lib/types.js'
import { TypeBadge } from '../ui/Badge.jsx'
import { ProgressBar } from '../ui/ProgressBar.jsx'
import { StatusMenu } from '../ui/StatusMenu.jsx'

/**
 * The ledger row — the alternative to the cover grid, for when you are auditing
 * the shelf rather than browsing it. Denser, aligned in columns, with the counts
 * in the monospace face so they form a readable column down the page.
 *
 * The status ink runs down the left edge as a full-height rule: at list density,
 * a colour bar scans far faster than a dot.
 */
export const ListRow = forwardRef(function ListRow({ entry, onOpen }, ref) {
  const { updateProgress, setStatus } = useLibrary()
  const ink = statusInk(entry.status)
  const total = entry.totalUnits

  const bump = (delta) => (e) => {
    e.stopPropagation()
    updateProgress(entry.id, entry.progress + delta)
  }

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      onClick={() => onOpen(entry)}
      className="group relative flex cursor-pointer items-center gap-3 border border-rule/12 bg-paper-2 p-2.5 pl-4 transition-colors hover:border-rule/25 sm:gap-4 sm:p-3 sm:pl-5"
    >
      <span aria-hidden className="ink-shift absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: ink }} />

      {entry.coverImage ? (
        <img
          src={entry.coverImage}
          alt=""
          loading="lazy"
          className="h-16 w-11 shrink-0 object-cover shadow-vol sm:h-[76px] sm:w-[52px]"
        />
      ) : (
        <div className="screentone h-16 w-11 shrink-0 bg-paper-3 sm:h-[76px] sm:w-[52px]" />
      )}

      <div className="min-w-0 flex-1">
        <p className="fs-narrow truncate text-[15px] font-bold text-ink group-hover:underline decoration-riso decoration-2 underline-offset-2">
          {entry.title}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <TypeBadge typeKey={entry.type} />
          <span
            className="fs-narrow ink-shift text-[10px] font-bold uppercase tracking-[0.12em]"
            style={{ color: ink }}
          >
            {statusLabel(entry.status, entry.type)}
          </span>
          {entry.year ? (
            <span className="tabular text-[11px] text-ink-muted">{entry.year}</span>
          ) : null}
          {entry.score > 0 && (
            <span className="tabular inline-flex items-center gap-0.5 text-[11px] font-bold text-blue">
              <Star className="h-3 w-3 fill-current" strokeWidth={0} />
              {entry.score}/10
            </span>
          )}
        </div>
        <ProgressBar
          value={entry.progress}
          total={total}
          statusKey={entry.status}
          className="mt-2.5 max-w-sm"
        />
      </div>

      <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={bump(-1)}
          disabled={entry.progress <= 0}
          className="grid h-8 w-8 place-items-center border border-rule/20 text-ink transition hover:bg-rule/[0.07] disabled:opacity-25"
          aria-label={`One less for ${entry.title}`}
        >
          <Minus className="h-4 w-4" strokeWidth={2.5} />
        </button>
        <span className="tabular min-w-[4.5rem] text-center text-sm font-bold text-ink">
          {entry.progress}
          {total ? <span className="font-normal text-ink-muted">/{total}</span> : ''}
          <span className="fs-narrow mt-0.5 block text-[9px] font-normal uppercase tracking-[0.1em] text-ink-muted">
            {unitNoun(entry.type, true)}
          </span>
        </span>
        <button
          onClick={bump(1)}
          disabled={total ? entry.progress >= total : false}
          className="grid h-8 w-8 place-items-center text-white transition hover:brightness-110 disabled:opacity-25"
          style={{ backgroundColor: ink }}
          aria-label={`One more for ${entry.title}`}
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
        </button>
      </div>

      <div className="hidden shrink-0 lg:block" onClick={(e) => e.stopPropagation()}>
        <StatusMenu
          value={entry.status}
          typeKey={entry.type}
          onChange={(s) => setStatus(entry.id, s)}
          align="end"
        />
      </div>
    </motion.div>
  )
})
