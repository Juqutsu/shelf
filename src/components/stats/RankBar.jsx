import { motion } from 'framer-motion'
import { usePrefs } from '../../context/PreferencesContext.jsx'

/**
 * A ranked horizontal bar list — one measure, one hue, sorted descending.
 *
 * This replaced a donut for the by-type breakdown: with four categories the
 * question is "how much of my shelf is manhwa", and ranked bars answer that by
 * length (which people compare accurately) instead of by angle (which they
 * don't). It also means the chart needs no categorical palette at all — one
 * series, so identity never rides on colour, and the label column carries it.
 *
 * Every row prints its own value, so the bars are a second reading of data that
 * is already legible as text. Percent-of-total appears on hover.
 *
 * @param data     [{ label, value }], any order — sorted here
 * @param total    denominator for the percentages (defaults to the sum)
 * @param scaleTo  what a full track means:
 *                 'total' — the whole shelf, so bar length reads as share. Use
 *                   when the categories partition the data (every title has
 *                   exactly one type).
 *                 'max'   — the largest row. Use when they don't, e.g. genres,
 *                   where one title counts in several rows and "share of the
 *                   shelf" would be meaningless.
 * @param unit     noun for the tooltip, e.g. "titles"
 */
export function RankBar({
  data,
  total,
  scaleTo = 'max',
  unit = 'titles',
  hue = 'rgb(var(--blue))',
}) {
  // Before the early return below — hooks cannot sit behind a condition.
  const { reducedMotion } = usePrefs()

  if (!data.length) {
    return <p className="py-8 text-center text-sm text-ink-muted">Nothing to count yet.</p>
  }

  const rows = [...data].sort((a, b) => b.value - a.value)
  const denom = total ?? rows.reduce((s, d) => s + d.value, 0)
  const full = scaleTo === 'total' ? denom || 1 : rows[0].value || 1

  return (
    <ul className="space-y-2.5">
      {rows.map((d, i) => {
        const pct = denom ? Math.round((d.value / denom) * 100) : 0
        return (
          <li key={d.label} className="group flex items-center gap-3">
            <span className="fs-narrow w-24 shrink-0 truncate text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted sm:w-28">
              {d.label}
            </span>

            <span className="relative h-3 flex-1 bg-rule/[0.07]">
              <motion.span
                initial={{ width: 0 }}
                animate={{ width: `${Math.max((d.value / full) * 100, 1.5)}%` }}
                // Width is not a transform, so framer-motion's reduced-motion
                // handling leaves it alone — these bars would keep growing for
                // someone who asked the app to stop moving. Hence the explicit
                // check rather than relying on MotionConfig.
                transition={
                  reducedMotion
                    ? { duration: 0, delay: 0 }
                    : { duration: 0.55, delay: i * 0.045, ease: [0.2, 0.8, 0.2, 1] }
                }
                className="absolute inset-y-0 left-0 rounded-r-[3px]"
                style={{ backgroundColor: hue }}
              />
              {/* Hover layer: the share of the shelf, which the bar length only
                  implies. Positioned over the track so it never shifts layout. */}
              <span className="pointer-events-none absolute -top-8 left-0 z-10 hidden whitespace-nowrap border border-rule/20 bg-paper-2 px-2 py-1 text-[11px] shadow-plate group-hover:block">
                <span className="tabular font-bold text-ink">
                  {d.value} {unit}
                </span>
                <span className="tabular text-ink-muted"> · {pct}%</span>
              </span>
            </span>

            <span className="tabular w-9 shrink-0 text-right text-[13px] font-bold text-ink">
              {d.value}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
