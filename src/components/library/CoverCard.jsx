import { forwardRef } from 'react'
import { motion } from 'framer-motion'
import { Plus, Minus } from 'lucide-react'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { TYPES, statusInk, statusLabel } from '../../lib/types.js'
import { TiltCard } from '../ui/TiltCard.jsx'

/**
 * A volume on the shelf — the signature object of the app.
 *
 * The card is a physical book, not a tile: it has a lit spine at the left edge,
 * a bookmark ribbon hanging over the top, a classification stamp in the corner,
 * and an *obi* — the paper band wrapped around the bottom of every Japanese
 * paperback. Here the obi carries the tracking data, and the band's own printed
 * rule *is* the progress bar; there is no separate progress widget.
 *
 * On hover the volume tilts toward the pointer and the obi slides off the
 * bottom edge, revealing the +/- controls underneath — the same gesture as
 * sliding the paper band off a book to actually read it.
 */
export const CoverCard = forwardRef(function CoverCard({ entry, onOpen }, ref) {
  const { updateProgress } = useLibrary()
  const { prefs } = usePrefs()

  const ink = statusInk(entry.status)
  const total = entry.totalUnits
  const pct = total ? Math.min(100, Math.round((entry.progress / total) * 100)) : 0
  // Pad to the width of the total so the numerals hold a stable column as the
  // count climbs — the whole reason for setting them in a monospace face.
  const pad = total ? String(total).length : 2
  const type = TYPES[entry.type]

  const bump = (delta) => (e) => {
    e.stopPropagation()
    updateProgress(entry.id, entry.progress + delta)
  }

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      className="group"
    >
      <TiltCard className="w-full cursor-pointer" enabled={prefs.coverTilt} onClick={() => onOpen(entry)}>
        {/* The volume itself. Everything inside is clipped to the trim edge. */}
        <div className="relative aspect-[2/3] w-full overflow-hidden rounded-card bg-paper-3 shadow-vol ring-1 ring-rule/15 transition-shadow duration-300 group-hover:shadow-vol-lift">
          {entry.coverImage ? (
            <img
              src={entry.coverImage}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="screentone absolute inset-0" />
          )}

          {/* The spine: a lit edge so the card reads as having real thickness
              once it rotates. */}
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 z-10 w-[7px]"
            style={{
              background:
                'linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,.14) 52%, rgba(255,255,255,.22) 80%, rgba(0,0,0,.3))',
            }}
          />

          {/* Quick controls, revealed as the obi slides away. */}
          <div className="absolute inset-x-0 bottom-0 z-0 flex items-center justify-center gap-2 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2 pb-3 pt-14 opacity-0 transition-opacity duration-300 group-focus-within:opacity-100 group-hover:opacity-100">
            <button
              onClick={bump(-1)}
              disabled={entry.progress <= 0}
              className="grid h-8 w-8 place-items-center rounded-obi bg-white/15 text-white ring-1 ring-inset ring-white/30 transition hover:bg-white/25 disabled:opacity-25"
              aria-label={`One less for ${entry.title}`}
            >
              <Minus className="h-4 w-4" strokeWidth={2.5} />
            </button>
            <span className="tabular min-w-[3ch] text-center text-sm font-bold text-white">
              {entry.progress}
            </span>
            <button
              onClick={bump(1)}
              disabled={total ? entry.progress >= total : false}
              className="grid h-8 w-8 place-items-center rounded-obi text-white transition hover:brightness-110 disabled:opacity-25"
              style={{ backgroundColor: ink }}
              aria-label={`One more for ${entry.title}`}
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>

          {/* ── The obi ────────────────────────────────────────────────────
              The paper band around the bottom of the volume. It carries the
              count and the status, and its printed rule is the progress. */}
          <div className="absolute inset-x-0 bottom-0 z-10 border-t border-rule/20 bg-paper-2 px-2 pb-2 pt-1.5 transition-transform duration-[380ms] ease-[cubic-bezier(.2,.8,.2,1)] group-focus-within:translate-y-full group-hover:translate-y-full">
            <div className="flex items-baseline justify-between gap-2">
              <span className="tabular text-[13px] font-bold leading-none text-ink">
                {String(entry.progress).padStart(pad, '0')}
                {total ? <span className="text-ink-muted">/{total}</span> : null}
              </span>
              <span
                className="fs-narrow ink-shift shrink-0 text-[9px] font-bold uppercase leading-none tracking-[0.14em]"
                style={{ color: ink }}
              >
                {statusLabel(entry.status, entry.type)}
              </span>
            </div>

            {total ? (
              <div className="mt-1.5 h-[3px] w-full bg-rule/15">
                <div
                  className="h-full transition-[width,background-color] duration-500 ease-out"
                  style={{ width: `${pct}%`, backgroundColor: ink }}
                />
              </div>
            ) : (
              // Ongoing series with no known total get a broken rule, because
              // the end of the run genuinely isn't known yet.
              <div
                className="mt-1.5 h-[3px] w-full opacity-45"
                style={{
                  backgroundImage: `repeating-linear-gradient(90deg, ${ink} 0 5px, transparent 5px 10px)`,
                }}
              />
            )}
          </div>
        </div>

        {/* These two sit outside the clipped volume so they can overhang its
            edges — and outside the overflow context, so their translateZ still
            parallaxes against the cover as the card turns. */}
        <span
          aria-hidden
          className="ink-shift pointer-events-none absolute -top-1.5 right-4 z-20 h-9 w-2.5"
          style={{
            backgroundColor: ink,
            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)',
            transform: 'translateZ(34px)',
          }}
        />
        <span
          className="tabular pointer-events-none absolute left-2.5 top-2.5 z-20 bg-paper px-1.5 py-[3px] text-[9px] font-bold uppercase leading-none tracking-[0.16em] text-ink"
          style={{ transform: 'translateZ(22px)' }}
        >
          {type?.badge}
        </span>
      </TiltCard>

      {/* Shelf label. Keeping the title off the artwork means the cover is never
          obscured — the thing you actually recognise a series by. */}
      <div className="mt-2.5">
        <button onClick={() => onOpen(entry)} className="block w-full text-left">
          <span className="fs-narrow line-clamp-2 text-[13px] font-semibold leading-tight text-ink decoration-riso decoration-2 underline-offset-2 group-hover:underline">
            {entry.title}
          </span>
        </button>
        <p className="tabular mt-1 text-[10px] uppercase tracking-[0.1em] text-ink-muted">
          {type?.label}
          {entry.year ? ` · ${entry.year}` : ''}
        </p>
      </div>
    </motion.div>
  )
})
