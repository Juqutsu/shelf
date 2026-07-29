import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { STATUS_ORDER } from '../../lib/types.js'
import { CoverCard } from './CoverCard.jsx'
import { ListRow } from './ListRow.jsx'
import { StatusPills } from './StatusPills.jsx'
import { FilterBar } from './FilterBar.jsx'
import { EmptyState } from './EmptyState.jsx'
import { SectionHead } from '../ui/SectionHead.jsx'

// Both class strings are complete literals — Tailwind scans source text, so a
// built-up string (e.g. a template with an interpolated column count) would
// emit no CSS at all.
const DENSITY_COLS = {
  comfortable: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6',
  compact: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-8',
}

/**
 * The shelf itself. Owns the filter/sort/view state, derives the visible set,
 * and renders either the cover grid or the ledger list.
 *
 * @param onOpenEntry  open an entry's sheet
 * @param onGoSearch   send the reader to Discover (from the empty state)
 */
export function LibraryGrid({ onOpenEntry, onGoSearch }) {
  const { entries } = useLibrary()
  const { prefs, setPref } = usePrefs()

  // Remembered state wins over both defaults; see the note on the settings page.
  const seed = prefs.rememberFilters && prefs.lastFilters ? prefs.lastFilters : null

  const [status, setStatus] = useState(seed?.status ?? 'ALL')
  const [typeFilter, setTypeFilter] = useState(seed?.typeFilter ?? null)
  const [genre, setGenre] = useState(seed?.genre ?? null)
  const [sort, setSort] = useState(seed?.sort ?? prefs.defaultSort)
  const [view, setView] = useState(seed?.view ?? prefs.defaultView)

  // Per-status counts for the tabs. These respect the type/genre filters so the
  // numbers always match what the tab would actually show.
  const counts = useMemo(() => {
    const base = entries.filter(
      (e) => (!typeFilter || e.type === typeFilter) && (!genre || e.genres?.includes(genre)),
    )
    const c = { ALL: base.length }
    for (const key of STATUS_ORDER) c[key] = 0
    for (const e of base) c[e.status] = (c[e.status] || 0) + 1
    return c
  }, [entries, typeFilter, genre])

  const genres = useMemo(() => {
    const set = new Set()
    entries.forEach((e) => e.genres?.forEach((g) => set.add(g)))
    return [...set].sort()
  }, [entries])

  const visible = useMemo(() => {
    const list = entries.filter((e) => {
      if (status !== 'ALL' && e.status !== status) return false
      if (typeFilter && e.type !== typeFilter) return false
      if (genre && !e.genres?.includes(genre)) return false
      return true
    })

    return list.sort((a, b) => {
      switch (sort) {
        case 'title':
          return a.title.localeCompare(b.title)
        case 'score':
          return (b.score || 0) - (a.score || 0) || b.updatedAt - a.updatedAt
        case 'added':
          return b.addedAt - a.addedAt
        case 'updated':
        default:
          return b.updatedAt - a.updatedAt
      }
    })
  }, [entries, status, typeFilter, genre, sort])

  // Persist whenever the shelf's own controls change. Guarded on the pref so
  // turning remembering off freezes the stored value instead of tracking it.
  const { rememberFilters } = prefs
  useEffect(() => {
    if (!rememberFilters) return
    setPref('lastFilters', { status, typeFilter, genre, sort, view })
  }, [rememberFilters, status, typeFilter, genre, sort, view, setPref])

  if (entries.length === 0) {
    return <EmptyState variant="library" onAction={onGoSearch} />
  }

  return (
    <section className="space-y-4">
      <SectionHead label="Everything" count={String(entries.length).padStart(3, '0')} />

      <StatusPills value={status} counts={counts} onChange={setStatus} />

      <FilterBar
        typeFilter={typeFilter}
        onType={setTypeFilter}
        genre={genre}
        genres={genres}
        onGenre={setGenre}
        sort={sort}
        onSort={setSort}
        view={view}
        onView={setView}
      />

      {/* What the status tabs above actually switch. Labelled by whichever tab
          is selected, so landing here announces which status is on show. */}
      <div id="shelf-results" role="tabpanel" aria-labelledby={`status-tab-${status}`}>
        {visible.length === 0 ? (
          <EmptyState variant="filter" />
        ) : view === 'grid' ? (
          // Wide row gaps: each volume carries a shelf label underneath, and the
          // label needs to sit closer to its own cover than to the next row.
          <div
            className={`grid gap-x-3 gap-y-7 pt-1 sm:gap-x-4 ${DENSITY_COLS[prefs.density] ?? DENSITY_COLS.comfortable}`}
          >
            <AnimatePresence mode="popLayout">
              {visible.map((entry) => (
                <CoverCard key={entry.id} entry={entry} onOpen={onOpenEntry} />
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <div className="space-y-2 pt-1">
            <AnimatePresence mode="popLayout">
              {visible.map((entry) => (
                <ListRow key={entry.id} entry={entry} onOpen={onOpenEntry} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  )
}
