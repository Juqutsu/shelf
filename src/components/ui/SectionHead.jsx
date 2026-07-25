import { cn } from '../../lib/cn.js'

/**
 * The one structural device the whole app uses: a mono eyebrow, a hairline rule
 * running to the end of the measure, and an optional count or action at the far
 * right. It encodes what a section *contains* — never decoration, and never
 * numbered, because none of these sections are a sequence.
 */
export function SectionHead({ label, count, action, className }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <h2 className="eyebrow shrink-0">{label}</h2>
      {count != null && <span className="tabular shrink-0 text-[10px] text-ink-muted">{count}</span>}
      <span aria-hidden className="h-px flex-1 bg-rule/15" />
      {action}
    </div>
  )
}
