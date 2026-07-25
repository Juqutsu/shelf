import { ChevronDown, LayoutGrid, Rows3 } from 'lucide-react'
import { SORT_OPTIONS, TYPE_ORDER, TYPES } from '../../lib/types.js'

/**
 * Secondary filters: type, genre, sort, and the grid/list toggle.
 *
 * Native <select> on purpose — these are plain single-choice fields, and the
 * platform control is faster on mobile, searchable by typing, and free. The
 * custom dropdown is saved for status, where the options carry colour.
 */
export function FilterBar({
  typeFilter,
  onType,
  genre,
  genres,
  onGenre,
  sort,
  onSort,
  view,
  onView,
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Field label="Type" value={typeFilter || ''} onChange={(v) => onType(v || null)}>
        <option value="">All types</option>
        {TYPE_ORDER.map((k) => (
          <option key={k} value={k}>
            {TYPES[k].label}
          </option>
        ))}
      </Field>

      {genres.length > 0 && (
        <Field label="Genre" value={genre || ''} onChange={(v) => onGenre(v || null)}>
          <option value="">All genres</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </Field>
      )}

      <Field label="Sort" value={sort} onChange={onSort}>
        {SORT_OPTIONS.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </Field>

      <div className="ml-auto flex items-center">
        <ViewButton active={view === 'grid'} onClick={() => onView('grid')} label="Cover grid">
          <LayoutGrid className="h-4 w-4" />
        </ViewButton>
        <ViewButton active={view === 'list'} onClick={() => onView('list')} label="List">
          <Rows3 className="h-4 w-4" />
        </ViewButton>
      </div>
    </div>
  )
}

function Field({ label, value, onChange, children }) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="fs-narrow cursor-pointer appearance-none border border-rule/20 bg-transparent py-[7px] pl-2.5 pr-7 text-[12px] font-bold uppercase tracking-[0.08em] text-ink outline-none transition hover:border-rule/40"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
    </label>
  )
}

function ViewButton({ active, onClick, label, children }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={`grid h-[34px] w-[34px] place-items-center border transition ${
        active
          ? 'border-riso bg-riso text-riso-ink'
          : 'border-rule/20 text-ink-muted hover:border-rule/40 hover:text-ink'
      } -ml-px first:ml-0`}
    >
      {children}
    </button>
  )
}
