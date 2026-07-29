import { SearchBar } from '../SearchBar.jsx'
import { useDiscover } from './useDiscover.js'
import { seasonLabel } from './season.js'
import { TrendingRank } from './TrendingRank.jsx'
import { SeasonGrid } from './SeasonGrid.jsx'
import { PageHead } from '../ui/PageHead.jsx'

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
      <PageHead
        className="pb-9"
        kicker="AniList · manga · manhwa · manhua · anime"
        title={
          <>
            What are you
            <br />
            starting?
          </>
        }
        subtitle="Search the catalogue, then put it on the shelf. Your progress, scores and notes stay on this device."
      />

      <SearchBar onPick={onPick} initialQuery={seedQuery} autoFocus />

      <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-x-10">
        <TrendingRank strand={trending} onPick={onPick} />
        <SeasonGrid strand={seasonList} label={seasonLabel(season)} onPick={onPick} />
      </div>
    </div>
  )
}
