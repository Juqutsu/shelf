import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Search, X } from 'lucide-react'
import { useSearch } from '../hooks/useSearch.js'
import { usePrefs } from '../context/PreferencesContext.jsx'
import { onThrottle } from '../lib/anilist.js'
import { TYPE_ORDER, TYPES } from '../lib/types.js'
import { SearchResults } from './SearchResults.jsx'

/**
 * The search field: a ruled form field with type filters and a live, debounced
 * result list beneath it.
 *
 * @param onPick        hands the chosen title up to open the detail sheet
 * @param initialQuery  seeds the field (the ⌘K palette hands off through this)
 */
export function SearchBar({ onPick, initialQuery = '', autoFocus = false }) {
  const [term, setTerm] = useState(initialQuery)
  const [typeFilter, setTypeFilter] = useState(null)
  const [focused, setFocused] = useState(false)
  const [throttleSecs, setThrottleSecs] = useState(0)
  const containerRef = useRef(null)
  const inputRef = useRef(null)

  const { prefs } = usePrefs()
  const { results, loading, error, retry } = useSearch(term, typeFilter, prefs.allowAdult)

  // Adopt a query handed over from elsewhere, and open the list for it.
  useEffect(() => {
    if (!initialQuery) return
    setTerm(initialQuery)
    setFocused(true)
    inputRef.current?.focus()
  }, [initialQuery])

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  // Surface AniList's rate-limit backoff instead of silently stalling.
  useEffect(() => onThrottle((secs) => setThrottleSecs(secs)), [])
  useEffect(() => {
    if (!throttleSecs) return
    const id = setTimeout(() => setThrottleSecs(0), throttleSecs * 1000)
    return () => clearTimeout(id)
  }, [throttleSecs])

  useEffect(() => {
    const onDoc = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setFocused(false)
    }
    const onKey = (e) => e.key === 'Escape' && setFocused(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const showDropdown = focused && term.trim().length > 0

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" />
        <input
          ref={inputRef}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onFocus={() => setFocused(true)}
          placeholder="Search manga, manhwa, manhua, anime…"
          className="field py-3 pl-11 pr-10 text-[15px]"
        />
        {term && (
          <button
            onClick={() => {
              setTerm('')
              inputRef.current?.focus()
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted transition hover:text-ink"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="no-scrollbar mt-2.5 flex gap-0 overflow-x-auto pb-0.5">
        <TypeTab active={typeFilter === null} onClick={() => setTypeFilter(null)}>
          All
        </TypeTab>
        {TYPE_ORDER.map((key) => (
          <TypeTab key={key} active={typeFilter === key} onClick={() => setTypeFilter(key)}>
            {TYPES[key].label}
          </TypeTab>
        ))}
      </div>

      <AnimatePresence>
        {throttleSecs > 0 && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fs-narrow mt-2.5 border-l-[3px] border-l-[var(--st-PAUSED)] bg-rule/[0.05] px-3 py-2 text-xs text-ink-muted"
          >
            AniList is rate-limiting. Results resume in {throttleSecs}s.
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDropdown && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
            className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden border border-rule/18 bg-paper-2 shadow-plate"
          >
            <SearchResults
              results={results}
              loading={loading}
              error={error}
              onRetry={retry}
              onPick={(media) => {
                onPick(media)
                setFocused(false)
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function TypeTab({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`fs-narrow -ml-px whitespace-nowrap border px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.08em] transition first:ml-0 ${
        active
          ? 'border-riso bg-riso text-riso-ink'
          : 'border-rule/20 text-ink-muted hover:border-rule/40 hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}
