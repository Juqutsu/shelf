import { useRef } from 'react'
import { motion } from 'framer-motion'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  Library,
  Search,
  Dices,
  BarChart3,
  Download,
  Upload,
  Moon,
  Sun,
  MoreHorizontal,
} from 'lucide-react'
import { useLibrary } from '../context/LibraryContext.jsx'
import { useTheme } from '../context/ThemeContext.jsx'
import { useToast } from './ui/Toast.jsx'

const TABS = [
  { key: 'library', label: 'Shelf', Icon: Library },
  { key: 'discover', label: 'Find', Icon: Search },
  { key: 'randomizer', label: 'Pick', Icon: Dices },
  { key: 'stats', label: 'Stats', Icon: BarChart3 },
]

/**
 * The masthead: a printed header band that sits on the paper and is separated
 * from it by a real rule, rather than a floating glass bar. The active tab is
 * marked with a riso rule that slides between tabs — the same mark that heads
 * every section below it, so one device carries navigation and structure.
 */
export function Navbar({ view, onView, onOpenCommand }) {
  const { exportLibrary, importLibrary, count } = useLibrary()
  const { theme, toggle } = useTheme()
  const toast = useToast()
  const fileRef = useRef(null)

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const n = await importLibrary(file)
      toast(`Imported ${n} titles`, 'success')
    } catch (err) {
      toast(err.message || "That file isn't a Shelf backup", 'error')
    } finally {
      e.target.value = '' // allow re-importing the same file
    }
  }

  const menuItem =
    'flex cursor-pointer select-none items-center gap-2.5 px-2.5 py-2 text-sm text-ink-muted ' +
    'outline-none data-[highlighted]:bg-rule/[0.08] data-[highlighted]:text-ink'

  return (
    <header className="masthead sticky top-0 z-50">
      <div className="mx-auto flex max-w-[92rem] items-center gap-3 px-4 py-3 sm:gap-4 sm:px-7">
        {/* Wordmark — the bookmark glyph is the same shape as the ribbon on
            every cover, so the mark is literally made of the product. */}
        <button
          onClick={() => onView('library')}
          className="flex shrink-0 items-center gap-2.5"
          aria-label="Go to shelf"
        >
          <span
            aria-hidden
            className="block h-7 w-[18px] bg-riso"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)' }}
          />
          <span className="hidden text-left sm:block">
            <span className="fs-xwide block text-[17px] font-extrabold leading-none tracking-[-0.02em] text-ink">
              SHELF
            </span>
            <span className="tabular mt-1 block text-[9px] uppercase tracking-[0.16em] text-ink-muted">
              {count} {count === 1 ? 'volume' : 'volumes'}
            </span>
          </span>
        </button>

        <nav className="mx-auto flex items-end gap-0.5 sm:gap-2">
          {TABS.map(({ key, label, Icon }) => {
            const active = view === key
            return (
              <button
                key={key}
                onClick={() => onView(key)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-1.5 px-2.5 pb-3 pt-2 transition-colors sm:px-3.5 ${
                  active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={active ? 2.5 : 2} />
                <span className="fs-narrow hidden text-[13px] font-bold uppercase tracking-[0.1em] sm:inline">
                  {label}
                </span>
                {active && (
                  <motion.span
                    layoutId="tab-rule"
                    className="absolute inset-x-0 -bottom-[13px] h-[3px] bg-riso"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  />
                )}
              </button>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={onOpenCommand}
            className="fs-narrow hidden items-center gap-2 border border-rule/20 py-[7px] pl-2.5 pr-2 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted transition hover:border-rule/40 hover:text-ink md:inline-flex"
          >
            <Search className="h-3.5 w-3.5" />
            Jump to
            <kbd className="tabular ml-1 border border-rule/20 px-1 py-px text-[10px] leading-none text-ink-muted">
              ⌘K
            </kbd>
          </button>

          <button
            onClick={toggle}
            className="grid h-9 w-9 place-items-center border border-rule/20 text-ink-muted transition hover:bg-rule/[0.07] hover:text-ink"
            title={theme === 'dark' ? 'Switch to Newsprint' : 'Switch to Ink'}
            aria-label="Toggle theme"
          >
            <motion.span
              key={theme}
              initial={{ rotate: -80, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              transition={{ duration: 0.22 }}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </motion.span>
          </button>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                className="grid h-9 w-9 place-items-center border border-rule/20 text-ink-muted transition hover:bg-rule/[0.07] hover:text-ink data-[state=open]:bg-rule/[0.07]"
                aria-label="Backup options"
              >
                <MoreHorizontal size={17} />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-[80] min-w-[13rem] border border-rule/15 bg-paper-2 p-1 shadow-plate data-[state=open]:animate-ink-in"
              >
                <DropdownMenu.Item
                  className={menuItem}
                  onSelect={() => {
                    exportLibrary()
                    toast('Backup saved to your downloads', 'success')
                  }}
                >
                  <Download className="h-4 w-4" />
                  Export backup
                </DropdownMenu.Item>
                <DropdownMenu.Item className={menuItem} onSelect={() => fileRef.current?.click()}>
                  <Upload className="h-4 w-4" />
                  Import backup
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            className="hidden"
          />
        </div>
      </div>
    </header>
  )
}
