import { statusInk } from '../../lib/types.js'
import { cn } from '../../lib/cn.js'

/**
 * A printed rule that fills as you read. Square ends, no glow — this is ink laid
 * on paper, not a lit bar. Used in the list view and the entry sheet; the grid
 * card prints its own rule directly into the obi instead.
 *
 * When `total` is unknown (an ongoing series), the rule is drawn broken rather
 * than hidden, so an ongoing run still reads as a run.
 */
export function ProgressBar({ value, total, statusKey = 'CURRENT', className }) {
  const ink = statusInk(statusKey)

  if (!total || total <= 0) {
    return (
      // No .ink-shift here: CSS cannot interpolate a gradient, so this rule
      // snaps to a new status colour while the rest of the row fades. Only an
      // unknown-total series draws it, and only the start rule can ever fire
      // for one, so it is a single snap on 3px of dashes.
      <div
        className={cn('h-[3px] w-full opacity-45', className)}
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${ink} 0 5px, transparent 5px 10px)`,
        }}
        aria-hidden
      />
    )
  }

  const pct = Math.min(100, Math.round((value / total) * 100))
  return (
    <div
      className={cn('h-[3px] w-full bg-rule/15', className)}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={total}
    >
      <div
        className="h-full transition-[width,background-color] duration-500 ease-out"
        style={{ width: `${pct}%`, backgroundColor: ink }}
      />
    </div>
  )
}
