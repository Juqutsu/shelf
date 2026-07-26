import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ToastProvider } from './components/ui/Toast.jsx'
import { Navbar } from './components/Navbar.jsx'
import { CommandPalette } from './components/CommandPalette.jsx'
import { SearchBar } from './components/SearchBar.jsx'
import { DetailModal } from './components/DetailModal.jsx'
import { ContinueShelf } from './components/library/ContinueShelf.jsx'
import { LibraryGrid } from './components/library/LibraryGrid.jsx'
import { EntryModal } from './components/library/EntryModal.jsx'
import { RandomizerView } from './components/randomizer/RandomizerView.jsx'
import { StatsDashboard } from './components/stats/StatsDashboard.jsx'
import { SettingsView } from './components/settings/SettingsView.jsx'
import { MergeDialog } from './components/account/MergeDialog.jsx'
import { useLibrary } from './context/LibraryContext.jsx'

/**
 * App shell. Owns the active view, the two modal targets, and the ⌘K palette:
 *   • `detailMedia` — a search result being previewed (DetailModal)
 *   • `openEntry`   — a shelved volume being edited (EntryModal)
 */
export default function App() {
  const [view, setView] = useState('library')
  const [detailMedia, setDetailMedia] = useState(null)
  const [openEntry, setOpenEntry] = useState(null)
  const [cmdOpen, setCmdOpen] = useState(false)
  // Seeds the Discover field when the palette hands off a query.
  const [seedQuery, setSeedQuery] = useState('')
  const { reconcile, resolveReconcile, exportLibrary } = useLibrary()

  const goSearch = (query = '') => {
    setSeedQuery(query)
    setView('discover')
  }

  return (
    <ToastProvider>
      <div className="relative flex min-h-screen flex-col">
        <Navbar view={view} onView={setView} onOpenCommand={() => setCmdOpen(true)} />

        <main className="mx-auto w-full max-w-[92rem] flex-1 px-4 pb-24 pt-6 sm:px-7 sm:pt-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {view === 'library' && (
                <div className="space-y-10">
                  <ContinueShelf onOpen={setOpenEntry} />
                  <LibraryGrid onOpenEntry={setOpenEntry} onGoSearch={() => goSearch()} />
                </div>
              )}

              {view === 'discover' && <DiscoverView onPick={setDetailMedia} seedQuery={seedQuery} />}

              {view === 'randomizer' && <RandomizerView />}

              {view === 'stats' && <StatsDashboard />}

              {view === 'settings' && <SettingsView />}
            </motion.div>
          </AnimatePresence>
        </main>

        <CommandPalette
          open={cmdOpen}
          onOpenChange={setCmdOpen}
          onOpenEntry={setOpenEntry}
          onView={setView}
          onSearchExternal={goSearch}
        />

        <AnimatePresence>
          {detailMedia && (
            <DetailModal media={detailMedia} onClose={() => setDetailMedia(null)} />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {openEntry && <EntryModal entry={openEntry} onClose={() => setOpenEntry(null)} />}
        </AnimatePresence>

        {reconcile?.needed && (
          <MergeDialog
            localCount={reconcile.localCount}
            accountCount={reconcile.accountCount}
            onMerge={() => resolveReconcile('merge')}
            onKeepAccount={() => resolveReconcile('keep-account')}
            onExport={exportLibrary}
          />
        )}
      </div>
    </ToastProvider>
  )
}

/**
 * Discover. A quiet, typographic opening — the shelf's own covers are the loud
 * part of this app, so the page that has none yet leads with type and a band of
 * screentone instead of inventing decoration.
 */
function DiscoverView({ onPick, seedQuery }) {
  return (
    <div className="mx-auto max-w-3xl">
      <header className="relative pb-9 pt-8 sm:pt-14">
        <span
          aria-hidden
          className="screentone tone-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-44"
        />
        <p className="eyebrow">AniList · manga · manhwa · manhua · anime</p>
        <h1 className="fs-xwide mt-4 text-[clamp(2.4rem,7.5vw,4.25rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.035em] text-ink">
          What are you
          <br />
          starting?
        </h1>
        <span aria-hidden className="mt-6 block h-[3px] w-24 bg-riso" />
        <p className="mt-5 max-w-md text-sm leading-relaxed text-ink-muted">
          Search the catalogue, then put it on the shelf. Your progress, scores and notes stay on
          this device.
        </p>
      </header>

      <SearchBar onPick={onPick} initialQuery={seedQuery} autoFocus />
    </div>
  )
}
