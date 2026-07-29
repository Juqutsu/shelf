import { useCallback, useEffect, useState } from 'react'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { TYPES, statusInk, unitNoun } from '../../lib/types.js'
import { SectionHead } from '../ui/SectionHead.jsx'

/**
 * The shelf opens on what you are in the middle of — not on a stat tile.
 *
 * A tracker's real subject is unfinished things, so the first thing on the page
 * is every volume with a bookmark still in it, laid out horizontally with the
 * count large and +1 within reach. The posters below are for browsing; this rail
 * is for the ten-second visit that is most of what this app is actually for.
 *
 * Landscape plates here, portrait posters below: the change of orientation does
 * the work of separating the two modes without a box around either.
 */
export function ContinueShelf({ onOpen }) {
  const { entries, updateProgress } = useLibrary()
  const reading = entries
    .filter((e) => e.status === 'CURRENT')
    .sort((a, b) => b.updatedAt - a.updatedAt)

  const [emblaRef, embla] = useEmblaCarousel({
    align: 'start',
    containScroll: 'trimSnaps',
    dragFree: true,
  })
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)

  const sync = useCallback((api) => {
    setCanPrev(api.canScrollPrev())
    setCanNext(api.canScrollNext())
  }, [])

  useEffect(() => {
    if (!embla) return
    sync(embla)
    embla.on('select', sync).on('reInit', sync)
    return () => {
      embla.off('select', sync).off('reInit', sync)
    }
  }, [embla, sync])

  if (reading.length === 0) return null

  const arrow =
    'grid h-7 w-7 place-items-center border border-rule/20 text-ink-muted transition ' +
    'hover:bg-rule/[0.07] hover:text-ink disabled:opacity-25 disabled:hover:bg-transparent'

  return (
    <section>
      <SectionHead
        label="Continue"
        count={String(reading.length).padStart(2, '0')}
        action={
          reading.length > 2 && (
            <div className="hidden gap-1.5 sm:flex">
              <button
                onClick={() => embla?.scrollPrev()}
                disabled={!canPrev}
                className={arrow}
                aria-label="Previous"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => embla?.scrollNext()}
                disabled={!canNext}
                className={arrow}
                aria-label="Next"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )
        }
      />

      <div className="mt-3 overflow-hidden" ref={emblaRef}>
        <ul className="flex gap-3">
          {reading.map((entry) => (
            <li
              key={entry.id}
              className="min-w-0 shrink-0 basis-[85%] sm:basis-[46%] lg:basis-[31%] xl:basis-[23.5%]"
            >
              <ContinueCard
                entry={entry}
                onOpen={onOpen}
                onBump={() => updateProgress(entry.id, entry.progress + 1)}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function ContinueCard({ entry, onOpen, onBump }) {
  const ink = statusInk(entry.status)
  const total = entry.totalUnits
  const pct = total ? Math.min(100, Math.round((entry.progress / total) * 100)) : null
  const atEnd = total ? entry.progress >= total : false

  return (
    <div className="plate group relative flex h-full gap-3 p-2.5 transition-colors hover:border-rule/25">
      {/* The card opens the sheet, and it has to be a real button to do that:
          as a div with onClick it was unreachable by keyboard, which made the
          shelf's primary card the one thing on the page a keyboard could not
          open.

          It covers the card rather than wrapping it because +1 is also a
          button, and a button inside a button is invalid HTML that browsers
          silently unnest. The two sit side by side in the DOM instead, with +1
          lifted above the overlay so it still takes its own clicks.

          The focus ring turns inward. The app's global treatment sits 2px
          outside the element, and this card lives in a carousel viewport with
          overflow hidden that trims exactly that far — measured in the browser:
          half the ring was cut on three sides. Drawn inside, it clears. */}
      <button
        type="button"
        onClick={() => onOpen(entry)}
        aria-label={`Open ${entry.title}`}
        className="absolute inset-0 cursor-pointer focus-visible:[outline-offset:-2px]"
      />

      {entry.coverImage ? (
        <img
          src={entry.coverImage}
          alt=""
          loading="lazy"
          className="h-[104px] w-[70px] shrink-0 object-cover shadow-vol"
        />
      ) : (
        <div className="screentone h-[104px] w-[70px] shrink-0 bg-paper-3" />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <p className="fs-narrow line-clamp-2 text-[13px] font-bold leading-tight text-ink">
          {entry.title}
        </p>
        <p className="tabular mt-1 text-[9px] uppercase tracking-[0.14em] text-ink-muted">
          {TYPES[entry.type]?.label}
        </p>

        <div className="mt-auto">
          <div className="flex items-end justify-between gap-2">
            <span className="tabular text-[22px] font-bold leading-none text-ink">
              {entry.progress}
              {total ? (
                <span className="text-[12px] font-normal text-ink-muted">/{total}</span>
              ) : null}
            </span>
            {/* relative z-10 keeps this above the overlay. Without it the
                overlay would swallow the click and +1 would open the sheet. */}
            <button
              onClick={onBump}
              disabled={atEnd}
              aria-label={`One more ${unitNoun(entry.type)} of ${entry.title}`}
              className="fs-narrow relative z-10 inline-flex shrink-0 items-center gap-1 border border-rule/25 bg-paper-2 px-2 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-ink transition hover:border-riso hover:text-riso-text disabled:opacity-30"
            >
              <Plus className="h-3 w-3" strokeWidth={3} />1
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2">
            {total ? (
              <>
                <div className="h-[3px] flex-1 bg-rule/15">
                  <div
                    className="h-full transition-[width] duration-500 ease-out"
                    style={{ width: `${pct}%`, backgroundColor: ink }}
                  />
                </div>
                <span className="tabular shrink-0 text-[9px] text-ink-muted">{pct}%</span>
              </>
            ) : (
              <span className="tabular text-[9px] uppercase tracking-[0.12em] text-ink-muted">
                {unitNoun(entry.type, true)} · ongoing
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
