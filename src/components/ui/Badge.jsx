import { Star } from 'lucide-react'
import { TYPES } from '../../lib/types.js'
import { cn } from '../../lib/cn.js'

/**
 * Origin stamp — JP / KR / CN / ANIME.
 *
 * Set as a hard-edged monospace stamp rather than a coloured pill: the palette
 * has exactly two inks and both are spoken for. Origin is a classification, so
 * it gets printed the way a library stamps a book — ink on paper.
 */
export function TypeBadge({ typeKey, className }) {
  const type = TYPES[typeKey]
  if (!type) return null
  return (
    <span
      className={cn(
        'tabular inline-flex items-center border border-rule/25 px-1.5 py-[3px]',
        'text-[9px] font-bold uppercase leading-none tracking-[0.16em] text-ink-muted',
        className,
      )}
    >
      {type.badge}
    </span>
  )
}

/** Neutral metadata chip — year, format, release status. */
export function MetaBadge({ children, className }) {
  return (
    <span
      className={cn(
        'fs-narrow inline-flex items-center gap-1 bg-rule/[0.07] px-1.5 py-[3px]',
        'text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Community score from AniList, 0–100. Set in the second ink. */
export function ScoreBadge({ score, className }) {
  if (!score) return null
  return (
    <span
      className={cn(
        'tabular inline-flex items-center gap-1 px-1.5 py-[3px] text-[11px] font-bold',
        'text-blue ring-1 ring-inset ring-blue/30',
        className,
      )}
    >
      <Star className="h-3 w-3 fill-current" strokeWidth={0} />
      {score}
    </span>
  )
}
