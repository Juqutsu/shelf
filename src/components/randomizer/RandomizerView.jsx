import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Dices } from 'lucide-react'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { TYPE_ORDER, TYPES } from '../../lib/types.js'
import { candidatePool, pickRandom, buildReel } from './pick.js'
import { SlotMachine } from './SlotMachine.jsx'
import { HeroResult } from './HeroResult.jsx'
import { EmptyState } from '../library/EmptyState.jsx'

/**
 * "Pick for me" — for the specific problem of owning forty planned titles and
 * being unable to choose one. Optional type/genre filters narrow the pool; a
 * roll riffles through the shelf and stops on a pick.
 *
 * Phases: 'idle' → 'spinning' → 'result'.
 */
export function RandomizerView() {
  const { entries } = useLibrary()
  const { reducedMotion } = usePrefs()
  const [type, setType] = useState(null)
  const [genre, setGenre] = useState(null)
  const [phase, setPhase] = useState('idle')
  const [reel, setReel] = useState([])
  const [winner, setWinner] = useState(null)

  const genres = useMemo(() => {
    const set = new Set()
    candidatePool(entries, { type }).forEach((e) => e.genres?.forEach((g) => set.add(g)))
    return [...set].sort()
  }, [entries, type])

  const pool = useMemo(() => candidatePool(entries, { type, genre }), [entries, type, genre])

  const roll = () => {
    if (!pool.length) return
    const pick = pickRandom(pool, winner?.id)
    setWinner(pick)
    setReel(buildReel(pool, pick))
    setPhase('spinning')
  }

  const totalPlan = candidatePool(entries).length

  return (
    <div className="mx-auto max-w-3xl">
      <header className="relative pb-8 pt-6 text-center sm:pt-10">
        <span
          aria-hidden
          className="screentone tone-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-32"
        />
        <h1 className="fs-xwide text-[clamp(2rem,6vw,3.25rem)] font-extrabold uppercase leading-[0.92] tracking-[-0.03em] text-ink">
          What&apos;s next?
        </h1>
        <span aria-hidden className="mx-auto mt-5 block h-[3px] w-20 bg-riso" />
        <p className="mt-4 text-sm text-ink-muted">
          One title, picked at random from everything you&apos;ve planned.
        </p>
      </header>

      {totalPlan === 0 ? (
        <EmptyState variant="plan" />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="flex">
              <Chip active={type === null} onClick={() => setType(null)}>
                Any
              </Chip>
              {TYPE_ORDER.map((k) => (
                <Chip
                  key={k}
                  active={type === k}
                  onClick={() => {
                    setType(type === k ? null : k)
                    setGenre(null)
                  }}
                >
                  {TYPES[k].label}
                </Chip>
              ))}
            </div>
            {genres.length > 0 && (
              <select
                value={genre || ''}
                onChange={(e) => setGenre(e.target.value || null)}
                aria-label="Genre"
                className="fs-narrow cursor-pointer appearance-none border border-rule/20 bg-transparent px-2.5 py-[7px] text-[12px] font-bold uppercase tracking-[0.08em] text-ink outline-none transition hover:border-rule/40"
              >
                <option value="">Any genre</option>
                {genres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}
          </div>

          <p className="tabular mt-4 text-center text-[11px] uppercase tracking-[0.14em] text-ink-muted">
            {String(pool.length).padStart(2, '0')} in the pool
          </p>

          <div className="mt-9 flex min-h-[22rem] flex-col items-center justify-center">
            <AnimatePresence mode="wait">
              {phase === 'idle' && (
                <motion.div
                  key="idle"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  // Same sequential-fade problem as the view switch in App:
                  // arriving on this tab plays this block's entrance on top of
                  // the view's own, which with motion reduced is two flashes
                  // stacked on the button.
                  transition={{ duration: reducedMotion ? 0 : 0.2 }}
                  className="text-center"
                >
                  <button
                    onClick={roll}
                    disabled={pool.length === 0}
                    className="btn-riso px-8 py-4 text-lg"
                  >
                    <Dices className="h-6 w-6" />
                    Pick for me
                  </button>
                  {pool.length === 0 && (
                    <p className="mt-4 text-sm text-ink-muted">
                      Nothing matches these filters. Widen them, or plan a few more titles.
                    </p>
                  )}
                </motion.div>
              )}

              {phase === 'spinning' && (
                <motion.div
                  key="spin"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <SlotMachine
                    reel={reel}
                    onLand={() => setTimeout(() => setPhase('result'), 400)}
                  />
                </motion.div>
              )}

              {phase === 'result' && winner && (
                <motion.div key="result" className="flex w-full flex-col items-center">
                  <HeroResult entry={winner} onReroll={roll} onStarted={() => setPhase('idle')} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </>
      )}
    </div>
  )
}

function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`fs-narrow -ml-px whitespace-nowrap border px-3 py-[7px] text-[12px] font-bold uppercase tracking-[0.08em] transition first:ml-0 ${
        active
          ? 'border-riso bg-riso text-riso-ink'
          : 'border-rule/20 text-ink-muted hover:border-rule/40 hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}
