import { SearchBar } from '../SearchBar.jsx'
import { useDiscover } from './useDiscover.js'
import { seasonLabel } from './season.js'
import { TrendingRank } from './TrendingRank.jsx'
import { SeasonGrid } from './SeasonGrid.jsx'

/**
 * Discover. A quiet, typographic opening — the shelf's own covers are the loud
 * part of this app, so the page leads with type and a band of screentone.
 *
 * This component composes and fetches nothing: every strand arrives from
 * useDiscover already carrying its own state, so one failing strand collapses
 * on its own without taking the page with it.
 */
export function DiscoverView({ onPick, seedQuery }) {
  const { season, trending, seasonList } = useDiscover()

  return (
    <div className="mx-auto max-w-5xl">
      <header className="relative pb-9 pt-8 sm:pt-14">
        <span
          aria-hidden
          className="screentone tone-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-44"
        />
        <p className="eyebrow">AniList · manga · manhwa · manhua · anime</p>
        <h1 className="fs-xwide mt-4 text-[clamp(2.4rem,7.5vw,4.25rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.035em] text-ink">
          What are you
          <br />
          starting?
        </h1>
        <span aria-hidden className="mt-6 block h-[3px] w-24 bg-riso" />
        <p className="mt-5 max-w-md text-sm leading-relaxed text-ink-muted">
          Search the catalogue, then put it on the shelf. Your progress, scores and notes stay on
          this device.
        </p>
      </header>

      <SearchBar onPick={onPick} initialQuery={seedQuery} autoFocus />

      <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-x-10">
        <TrendingRank strand={trending} onPick={onPick} />
        <SeasonGrid strand={seasonList} label={seasonLabel(season)} onPick={onPick} />
      </div>
    </div>
  )
}
