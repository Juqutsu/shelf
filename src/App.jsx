import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ToastProvider } from './components/ui/Toast.jsx'
import { Navbar } from './components/Navbar.jsx'
import { CommandPalette } from './components/CommandPalette.jsx'
import { DetailModal } from './components/DetailModal.jsx'
import { ContinueShelf } from './components/library/ContinueShelf.jsx'
import { LibraryGrid } from './components/library/LibraryGrid.jsx'
import { EntryModal } from './components/library/EntryModal.jsx'
import { DiscoverView } from './components/discover/DiscoverView.jsx'
import { BrowseView } from './components/browse/BrowseView.jsx'
import { ListView } from './components/browse/ListView.jsx'
import { RandomizerView } from './components/randomizer/RandomizerView.jsx'
import { StatsDashboard } from './components/stats/StatsDashboard.jsx'
import { SettingsView } from './components/settings/SettingsView.jsx'
import { MergeDialog } from './components/account/MergeDialog.jsx'
import { useLibrary } from './context/LibraryContext.jsx'
import { usePrefs } from './context/PreferencesContext.jsx'
import { useRoute } from './hooks/useRoute.js'

/**
 * App shell. Owns the active view, the two modal targets, and the ⌘K palette:
 *   • `detailMedia` — a search result being previewed (DetailModal)
 *   • `openEntryId` — the id of the shelved volume being edited (EntryModal)
 */
export default function App() {
  const { route, navigate } = useRoute()
  const view = route.name
  const setView = (name) => navigate({ name })
  const [detailMedia, setDetailMedia] = useState(null)
  const [openEntryId, setOpenEntryId] = useState(null)
  const [cmdOpen, setCmdOpen] = useState(false)
  // Seeds the Discover field when the palette hands off a query.
  const [seedQuery, setSeedQuery] = useState('')
  const { reconcile, resolveReconcile, exportLibrary } = useLibrary()
  const { reducedMotion } = usePrefs()

  const goSearch = (query = '') => {
    setSeedQuery(query)
    navigate({ name: 'find' })
  }

  // The sheet is opened with an entry but only its id is kept. Holding the
  // object would freeze the sheet at the moment it opened: the store would move
  // on and the sheet would keep painting the copy it was handed.
  const openSheet = (entry) => setOpenEntryId(entry.id)

  return (
    <ToastProvider>
      {/* dvh, not vh: on mobile Safari 100vh is the viewport with the address
          bar hidden, so the shell stands taller than the screen on load and the
          page settles downward as the bar retracts. dvh tracks what is actually
          visible. */}
      <div className="relative flex min-h-[100dvh] flex-col">
        <Navbar view={view} onView={setView} onOpenCommand={() => setCmdOpen(true)} />

        <main className="mx-auto w-full max-w-[92rem] flex-1 px-4 pb-24 pt-6 sm:px-7 sm:pt-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={view === 'list' ? `list:${route.params.tab}:${route.params.section}` : view}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              // mode="wait" runs the exit to completion before the arrival
              // starts, so one tab click is two fades in sequence. With motion
              // reduced there is no movement left to carry them and they read
              // as the page flashing twice — so the switch becomes instant.
              transition={{ duration: reducedMotion ? 0 : 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {view === 'library' && (
                <div className="space-y-10">
                  <ContinueShelf onOpen={openSheet} />
                  <LibraryGrid onOpenEntry={openSheet} onGoSearch={() => goSearch()} />
                </div>
              )}

              {view === 'find' && <DiscoverView onPick={setDetailMedia} seedQuery={seedQuery} />}

              {view === 'browse' && (
                <BrowseView tab={route.params.tab} onPick={setDetailMedia} onNavigate={navigate} />
              )}

              {view === 'list' && (
                <ListView
                  tab={route.params.tab}
                  section={route.params.section}
                  filters={route.query}
                  onPick={setDetailMedia}
                  onNavigate={navigate}
                />
              )}

              {view === 'randomizer' && <RandomizerView />}

              {view === 'stats' && <StatsDashboard />}

              {view === 'settings' && <SettingsView />}
            </motion.div>
          </AnimatePresence>
        </main>

        <CommandPalette
          open={cmdOpen}
          onOpenChange={setCmdOpen}
          onOpenEntry={openSheet}
          onView={setView}
          onSearchExternal={goSearch}
        />

        <AnimatePresence>
          {detailMedia && (
            <DetailModal media={detailMedia} onClose={() => setDetailMedia(null)} />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {openEntryId && <EntryModal entryId={openEntryId} onClose={() => setOpenEntryId(null)} />}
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
