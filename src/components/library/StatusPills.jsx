import { motion } from 'framer-motion'
import { STATUS_ORDER, statusInk } from '../../lib/types.js'

// The shelf mixes read and watched media, so these tabs use combined labels.
// Kept short — the count next to each one is the information that varies.
const COMBINED_LABELS = {
  CURRENT: 'In progress',
  PLANNING: 'Planned',
  COMPLETED: 'Finished',
  PAUSED: 'On hold',
  DROPPED: 'Dropped',
}

/**
 * Status tabs with live counts. Marked with the same sliding riso rule as the
 * masthead, so "where you are" reads identically at both levels of navigation.
 * `value` is a status key or 'ALL'.
 */
export function StatusPills({ value, counts, onChange }) {
  const tab = (key, label) => {
    const active = value === key
    const count = key === 'ALL' ? counts.ALL : counts[key] || 0
    return (
      <button
        key={key}
        onClick={() => onChange(key)}
        aria-pressed={active}
        className={`relative flex shrink-0 items-baseline gap-1.5 whitespace-nowrap pb-2.5 pt-1 transition-colors ${
          active ? 'text-ink' : 'text-ink-muted hover:text-ink'
        }`}
      >
        {key !== 'ALL' && (
          <span
            className="mb-px inline-block h-2 w-2 shrink-0 self-center"
            style={{ backgroundColor: statusInk(key) }}
          />
        )}
        <span className="fs-narrow text-[13px] font-bold uppercase tracking-[0.1em]">{label}</span>
        <span className="tabular text-[11px] opacity-60">{String(count).padStart(2, '0')}</span>
        {active && (
          <motion.span
            layoutId="status-rule"
            className="absolute inset-x-0 bottom-0 h-[3px] bg-riso"
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          />
        )}
      </button>
    )
  }

  return (
    <div className="no-scrollbar -mb-px flex gap-5 overflow-x-auto border-b border-rule/15 sm:gap-7">
      {tab('ALL', 'All')}
      {STATUS_ORDER.map((key) => tab(key, COMBINED_LABELS[key]))}
    </div>
  )
}
