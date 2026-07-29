import { useEffect, useMemo, useState } from 'react'
import { Command } from 'cmdk'
import {
  Library,
  Search,
  Dices,
  BarChart3,
  Moon,
  Sun,
  Download,
  Plus,
  CornerDownLeft,
  Settings,
} from 'lucide-react'
import { useLibrary } from '../context/LibraryContext.jsx'
import { usePrefs } from '../context/PreferencesContext.jsx'
import { useToast } from './ui/Toast.jsx'
import { TYPES, statusInk, statusLabel } from '../lib/types.js'

/**
 * ⌘K — jump to any volume, move around, or log a chapter without leaving the
 * keyboard. A tracker is a thing you touch in ten-second bursts ("read one more
 * chapter, log it, close"), so the fastest possible path to +1 matters more
 * here than in most apps: every shelf result carries its own inline +1.
 *
 * cmdk handles the fuzzy matching, list virtualisation and roving focus; the
 * dialog underneath it is Radix, so focus trapping and scroll locking are free.
 */
export function CommandPalette({ open, onOpenChange, onOpenEntry, onView, onSearchExternal }) {
  const { entries, updateProgress, exportLibrary } = useLibrary()
  const { resolvedTheme, toggleTheme } = usePrefs()
  const toast = useToast()
  const [query, setQuery] = useState('')

  // ⌘K / Ctrl+K from anywhere.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  // Currently-reading first: that's what you almost always came here for.
  const ranked = useMemo(() => {
    const weight = { CURRENT: 0, PAUSED: 1, PLANNING: 2, COMPLETED: 3, DROPPED: 4 }
    return [...entries].sort(
      (a, b) => (weight[a.status] ?? 9) - (weight[b.status] ?? 9) || b.updatedAt - a.updatedAt,
    )
  }, [entries])

  const run = (fn) => () => {
    fn()
    onOpenChange(false)
  }

  const item =
    'group relative flex cursor-pointer select-none items-center gap-3 px-3 py-2.5 text-sm ' +
    'text-ink-muted outline-none data-[selected=true]:bg-rule/[0.07] data-[selected=true]:text-ink'

  const heading =
    'px-3 pb-1 pt-3 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-ink-muted'

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Jump to"
      shouldFilter
      overlayClassName="fixed inset-0 z-[90] bg-black/45 backdrop-blur-[2px] data-[state=open]:animate-ink-in"
      contentClassName="fixed left-1/2 top-[12vh] z-[95] w-[min(94vw,40rem)] -translate-x-1/2 border border-rule/20 bg-paper-2 shadow-plate data-[state=open]:animate-ink-in"
    >
      <div className="flex items-center gap-3 border-b border-rule/15 px-4">
        <Search className="h-4 w-4 shrink-0 text-ink-muted" />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Find a title, or jump somewhere…"
          className="w-full bg-transparent py-4 text-[15px] text-ink outline-none placeholder:text-ink-muted"
        />
        <kbd className="tabular hidden shrink-0 border border-rule/20 px-1.5 py-0.5 text-[10px] text-ink-muted sm:block">
          ESC
        </kbd>
      </div>

      <Command.List className="max-h-[58vh] overflow-y-auto overflow-x-hidden p-1">
        <Command.Empty className="px-3 py-10 text-center text-sm text-ink-muted">
          Nothing on the shelf matches that.
          {query && (
            <button
              onClick={run(() => onSearchExternal(query))}
              className="mt-3 block w-full text-riso-text underline underline-offset-4"
            >
              Search AniList for “{query}” instead
            </button>
          )}
        </Command.Empty>

        {ranked.length > 0 && (
          <Command.Group>
            <div className={heading}>On your shelf</div>
            {ranked.map((entry) => {
              const ink = statusInk(entry.status)
              const total = entry.totalUnits
              const atEnd = total ? entry.progress >= total : false
              return (
                <Command.Item
                  key={entry.id}
                  value={`${entry.title} ${TYPES[entry.type]?.label ?? ''}`}
                  onSelect={run(() => onOpenEntry(entry))}
                  className={item}
                >
                  <span className="absolute inset-y-0 left-0 w-[3px] opacity-0 group-data-[selected=true]:opacity-100" style={{ backgroundColor: ink }} />
                  {entry.coverImage ? (
                    <img
                      src={entry.coverImage}
                      alt=""
                      className="h-11 w-[30px] shrink-0 object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="screentone h-11 w-[30px] shrink-0 bg-paper-3" />
                  )}

                  <span className="min-w-0 flex-1">
                    <span className="fs-narrow block truncate font-semibold text-ink">
                      {entry.title}
                    </span>
                    <span className="tabular mt-0.5 block text-[10px] uppercase tracking-[0.1em]">
                      <span style={{ color: ink }}>{statusLabel(entry.status, entry.type)}</span>
                      <span className="text-ink-muted">
                        {' · '}
                        {entry.progress}
                        {total ? `/${total}` : ''}
                      </span>
                    </span>
                  </span>

                  {/* Inline +1. Stops the select so the palette stays open and
                      you can log several in a row. */}
                  <button
                    disabled={atEnd}
                    onClick={(e) => {
                      e.stopPropagation()
                      updateProgress(entry.id, entry.progress + 1)
                      toast(`${entry.title} — ${entry.progress + 1}`, 'success')
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="fs-narrow hidden shrink-0 items-center gap-1 border border-rule/20 px-2 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted transition hover:border-riso hover:text-riso-text disabled:opacity-30 group-data-[selected=true]:flex"
                  >
                    <Plus className="h-3 w-3" strokeWidth={3} />1
                  </button>
                  <CornerDownLeft className="h-3.5 w-3.5 shrink-0 opacity-0 group-data-[selected=true]:opacity-60" />
                </Command.Item>
              )
            })}
          </Command.Group>
        )}

        <Command.Group>
          <div className={heading}>Go</div>
          <Command.Item value="shelf library" onSelect={run(() => onView('library'))} className={item}>
            <Library className="h-4 w-4" /> Shelf
          </Command.Item>
          <Command.Item value="find discover search" onSelect={run(() => onView('find'))} className={item}>
            <Search className="h-4 w-4" /> Find something new
          </Command.Item>
          <Command.Item value="pick random randomizer" onSelect={run(() => onView('randomizer'))} className={item}>
            <Dices className="h-4 w-4" /> Pick for me
          </Command.Item>
          <Command.Item value="stats reading" onSelect={run(() => onView('stats'))} className={item}>
            <BarChart3 className="h-4 w-4" /> Stats
          </Command.Item>
          <Command.Item value="settings preferences options" onSelect={run(() => onView('settings'))} className={item}>
            <Settings className="h-4 w-4" /> Settings
          </Command.Item>
        </Command.Group>

        <Command.Group>
          <div className={heading}>Do</div>
          {query && (
            <Command.Item
              value={`search anilist ${query}`}
              onSelect={run(() => onSearchExternal(query))}
              className={item}
            >
              <Search className="h-4 w-4" /> Search AniList for “{query}”
            </Command.Item>
          )}
          <Command.Item value="theme dark light toggle" onSelect={run(toggleTheme)} className={item}>
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            Switch to {resolvedTheme === 'dark' ? 'Newsprint' : 'Ink'}
          </Command.Item>
          <Command.Item
            value="export backup download"
            onSelect={run(() => {
              exportLibrary()
              toast('Backup saved to your downloads', 'success')
            })}
            className={item}
          >
            <Download className="h-4 w-4" /> Export backup
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  )
}
