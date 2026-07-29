import { SECTIONS } from './sections.js'
import { useBrowse } from './useBrowse.js'
import { BrowseSection } from './BrowseSection.jsx'
import { currentSeason, seasonLabel } from '../discover/season.js'

const TABS = [
  { key: 'anime', label: 'Anime' },
  { key: 'manga', label: 'Manga' },
]

/**
 * The catalogue. Find asks what YOU are starting; this page asks what everyone
 * else is on, and the two never carry the same content.
 *
 * Composes and fetches nothing — the rule DiscoverView already follows.
 */
export function BrowseView({ tab, onPick, onNavigate }) {
  const { status, sections, retry } = useBrowse(tab)
  const list = SECTIONS[tab] ?? SECTIONS.anime

  return (
    <div className="mx-auto max-w-[92rem]">
      <header className="relative pb-2 pt-8 sm:pt-12">
        <span
          aria-hidden
          className="screentone tone-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-40"
        />
        <p className="eyebrow">AniList · the whole catalogue</p>
        <h1 className="fs-xwide mt-4 text-[clamp(2.2rem,6vw,3.6rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.035em] text-ink">
          What everyone&apos;s
          <br />
          on right now
        </h1>
        <span aria-hidden className="mt-5 block h-[3px] w-24 bg-riso" />
      </header>

      <div className="mt-7 flex items-center gap-2 border-b border-rule/15 pb-3">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => onNavigate({ name: 'browse', params: { tab: key } })}
            aria-current={tab === key ? 'page' : undefined}
            className={`fs-xwide rounded-obi px-2.5 py-1 text-[15px] font-extrabold uppercase transition-colors ${
              tab === key
                ? 'bg-riso text-riso-ink shadow-misprint'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
        <span className="tabular ml-auto text-[10px] uppercase tracking-[0.12em] text-ink-muted">
          {tab === 'anime' ? seasonLabel(currentSeason()) : 'manga · manhwa · manhua'}
        </span>
      </div>

      {status === 'error' ? (
        <p className="py-14 text-sm text-ink-muted">
          The catalogue didn&apos;t load.{' '}
          <button onClick={retry} className="font-semibold text-riso-text underline">
            Try again
          </button>
        </p>
      ) : (
        <div className="mt-9 space-y-10">
          {list.map((section) => {
            const media = sections[section.key] ?? []
            if (status === 'ready' && media.length === 0) return null
            return (
              <BrowseSection
                key={section.key}
                section={section}
                media={media}
                loading={status === 'loading'}
                onPick={onPick}
                onViewAll={() =>
                  onNavigate({
                    name: 'list',
                    params: { tab, section: section.key },
                  })
                }
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
