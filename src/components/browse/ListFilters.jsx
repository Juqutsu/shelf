import { FORMATS, GENRES, STATUSES, YEARS, humanise } from '../../lib/genres.js'

const Select = ({ label, value, options, format = humanise, onChange }) => (
  <label className="relative">
    <span className="sr-only">{label}</span>
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className={`tabular cursor-pointer rounded-obi border bg-paper-2 px-2.5 py-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink ${
        value ? 'border-riso shadow-[inset_0_-2px_0_rgb(var(--riso))]' : 'border-rule/16'
      }`}
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {format(option)}
        </option>
      ))}
    </select>
  </label>
)

/**
 * The four filters, written straight into the URL by the caller. Nothing is
 * held here — a filter that lived in component state would not survive a
 * reload, and the page would lie about what it is showing.
 */
export function ListFilters({ tab, filters, onChange }) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value })
  const any = Object.values(filters).some(Boolean)

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-rule/15 pb-4 pt-4">
      <Select label="Genre" value={filters.genre} options={GENRES} format={(g) => g} onChange={set('genre')} />
      <Select label="Year" value={filters.year} options={YEARS} format={(y) => y} onChange={set('year')} />
      <Select label="Format" value={filters.format} options={FORMATS[tab]} onChange={set('format')} />
      <Select label="Status" value={filters.status} options={STATUSES} onChange={set('status')} />
      {any && (
        <button
          onClick={() => onChange({})}
          className="eyebrow ml-auto hover:text-ink"
        >
          Clear filters
        </button>
      )}
    </div>
  )
}
