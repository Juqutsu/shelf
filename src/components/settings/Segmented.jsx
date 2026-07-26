import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn.js'

/**
 * The one custom control on the settings page. Borrows its look from the
 * grid/list toggle in FilterBar — bordered cells, the active one filled in
 * riso — so settings and the shelf share a vocabulary instead of inventing
 * a second one. Booleans use it too, via BOOL_OPTIONS, which is why the page
 * needs no switch component.
 */
export function Segmented({ value, onChange, options, disabled = false }) {
  return (
    <div className={cn('flex items-center', disabled && 'pointer-events-none opacity-40')}>
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            disabled={disabled}
            className={cn(
              'fs-narrow -ml-px border px-3 py-[7px] text-[12px] font-bold uppercase',
              'tracking-[0.08em] transition first:ml-0',
              active
                ? 'border-riso bg-riso text-riso-ink'
                : 'border-rule/20 text-ink-muted hover:border-rule/40 hover:text-ink',
            )}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export const BOOL_OPTIONS = [
  { value: true, label: 'On' },
  { value: false, label: 'Off' },
]

/**
 * The second and last idiom: a native <select>, for single choices with more
 * options than fit in a row of segments. Same reasoning as FilterBar — the
 * platform control is faster on mobile and searchable by typing.
 */
export function SelectField({ value, onChange, options, disabled = false, label }) {
  return (
    <label className={cn('relative block', disabled && 'pointer-events-none opacity-40')}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'fs-narrow cursor-pointer appearance-none border border-rule/20 bg-transparent',
          'py-[7px] pl-2.5 pr-7 text-[12px] font-bold uppercase tracking-[0.08em] text-ink',
          'outline-none transition hover:border-rule/40',
        )}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
    </label>
  )
}
