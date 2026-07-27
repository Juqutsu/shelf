import { STATUSES, statusInk } from '../../lib/types.js'
import { cn } from '../../lib/cn.js'

/**
 * A square ink chip for a status. Square, not round — every mark in this system
 * is printed, and the only circles allowed are screentone dots.
 */
export function StatusDot({ statusKey, className }) {
  if (!STATUSES[statusKey]) return null
  return (
    <span
      className={cn('ink-shift inline-block h-2 w-2 shrink-0', className)}
      style={{ backgroundColor: statusInk(statusKey) }}
    />
  )
}

/**
 * A bookmark ribbon hanging over the top edge of a cover, notched at the tail.
 * Absolutely positioned — the parent supplies the anchor.
 */
export function StatusRibbon({ statusKey, className }) {
  if (!STATUSES[statusKey]) return null
  return (
    <span
      aria-hidden
      className={cn('ink-shift absolute -top-1.5 right-4 z-20 h-9 w-2.5', className)}
      style={{
        backgroundColor: statusInk(statusKey),
        clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)',
      }}
    />
  )
}
