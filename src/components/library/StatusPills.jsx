import { useRef } from 'react'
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

const KEYS = ['ALL', ...STATUS_ORDER]

/**
 * Status tabs with live counts. Marked with the same sliding riso rule as the
 * masthead, so "where you are" reads identically at both levels of navigation.
 * `value` is a status key or 'ALL'.
 *
 * These are tabs, and now say so. They used to carry aria-pressed, which
 * describes a toggle that stands on its own — it cannot express that exactly
 * one of six is chosen, so a screen reader announced six independent switches
 * and no relationship between them.
 *
 * Saying `role="tab"` is a promise about the keyboard, so the keyboard is
 * implemented with it: one stop in the tab order rather than six, and arrows to
 * move between them. Declaring the role without that would be worse than the
 * toggle it replaces, because it tells people arrow keys work and then ignores
 * them.
 */
export function StatusPills({ value, counts, onChange }) {
  const refs = useRef({})

  // Selection follows focus. The panel below is a client-side filter over an
  // array already in memory, so there is nothing to load and no reason to make
  // people press Enter to see the result.
  const onKeyDown = (event) => {
    const at = KEYS.indexOf(value)
    const to = {
      ArrowRight: KEYS[(at + 1) % KEYS.length],
      ArrowLeft: KEYS[(at - 1 + KEYS.length) % KEYS.length],
      Home: KEYS[0],
      End: KEYS[KEYS.length - 1],
    }[event.key]

    if (!to) return
    event.preventDefault()
    onChange(to)
    refs.current[to]?.focus()
  }

  const tab = (key, label) => {
    const active = value === key
    const count = key === 'ALL' ? counts.ALL : counts[key] || 0
    return (
      <button
        key={key}
        ref={(node) => (refs.current[key] = node)}
        id={`status-tab-${key}`}
        role="tab"
        aria-selected={active}
        aria-controls="shelf-results"
        // Roving tabindex: the group is one stop, not six, so Tab moves on to
        // the filters below instead of walking every status first.
        tabIndex={active ? 0 : -1}
        onClick={() => onChange(key)}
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
    <div
      role="tablist"
      aria-label="Filter the shelf by status"
      onKeyDown={onKeyDown}
      className="no-scrollbar -mb-px flex gap-5 overflow-x-auto border-b border-rule/15 sm:gap-7"
    >
      {tab('ALL', 'All')}
      {STATUS_ORDER.map((key) => tab(key, COMBINED_LABELS[key]))}
    </div>
  )
}
