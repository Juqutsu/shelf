import { useMemo } from 'react'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { STATUS_ORDER, STATUSES, TYPES, TYPE_ORDER, statusInk } from '../../lib/types.js'
import { StatTile } from './StatTile.jsx'
import { RankBar } from './RankBar.jsx'
import { SectionHead } from '../ui/SectionHead.jsx'
import { EmptyState } from '../library/EmptyState.jsx'

/**
 * The reading record. Everything is derived from the library on the client —
 * there is no server and no history table, so this is a snapshot of the shelf as
 * it stands, not a trend over time. It deliberately doesn't pretend otherwise.
 *
 * Colour does no identifying work in the two charts: both are single-series, so
 * every bar carries its own label and value as text. The one place colour is
 * load-bearing is the status row, where each ink always ships with its name.
 */
export function StatsDashboard() {
  const { entries } = useLibrary()

  const stats = useMemo(() => {
    const byStatus = Object.fromEntries(STATUS_ORDER.map((k) => [k, 0]))
    const byType = Object.fromEntries(TYPE_ORDER.map((k) => [k, 0]))
    const genreCounts = {}
    let chaptersRead = 0
    let episodesWatched = 0
    let finishedUnits = 0
    let scoreSum = 0
    let scoreCount = 0

    for (const e of entries) {
      byStatus[e.status] = (byStatus[e.status] || 0) + 1
      byType[e.type] = (byType[e.type] || 0) + 1
      if (e.type === 'ANIME') episodesWatched += e.progress || 0
      else chaptersRead += e.progress || 0
      if (e.status === 'COMPLETED') finishedUnits += e.progress || 0
      e.genres?.forEach((g) => (genreCounts[g] = (genreCounts[g] || 0) + 1))
      if (e.score > 0) {
        scoreSum += e.score
        scoreCount += 1
      }
    }

    return {
      byStatus,
      typeData: TYPE_ORDER.filter((k) => byType[k] > 0).map((k) => ({
        label: TYPES[k].label,
        value: byType[k],
      })),
      topGenres: Object.entries(genreCounts)
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8),
      chaptersRead,
      episodesWatched,
      finishedUnits,
      meanScore: scoreCount ? (scoreSum / scoreCount).toFixed(1) : '—',
      scoreCount,
      total: entries.length,
    }
  }, [entries])

  if (entries.length === 0) {
    return <EmptyState variant="library" />
  }

  return (
    <div className="space-y-10">
      <header className="relative pt-4">
        <h1 className="fs-xwide text-[clamp(1.8rem,5vw,2.75rem)] font-extrabold uppercase leading-[0.95] tracking-[-0.03em] text-ink">
          The record
        </h1>
        <span aria-hidden className="mt-4 block h-[3px] w-16 bg-riso" />
      </header>

      <section className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-4">
        <StatTile label="On the shelf" value={String(stats.total).padStart(2, '0')} sub="titles" />
        <StatTile
          label="Chapters read"
          value={stats.chaptersRead.toLocaleString()}
          delay={0.05}
          sub={stats.chaptersRead === 0 ? 'none logged yet' : undefined}
        />
        <StatTile
          label="Episodes watched"
          value={stats.episodesWatched.toLocaleString()}
          delay={0.1}
          sub={stats.episodesWatched === 0 ? 'none logged yet' : undefined}
        />
        <StatTile
          label="Your mean score"
          value={stats.meanScore}
          delay={0.15}
          sub={stats.scoreCount ? `from ${stats.scoreCount} rated` : 'nothing rated yet'}
        />
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <SectionHead label="By type" />
          <div className="mt-4">
            {/* Types partition the shelf, so a full track is the whole shelf and
                bar length reads directly as share. */}
            <RankBar data={stats.typeData} total={stats.total} scaleTo="total" unit="titles" />
          </div>
        </section>

        <section>
          <SectionHead label="Most-read genres" />
          <div className="mt-4">
            {/* Genres overlap — one title counts in several — so these scale to
                the largest row, not to the shelf. */}
            <RankBar data={stats.topGenres} total={stats.total} scaleTo="max" unit="titles" />
          </div>
        </section>
      </div>

      <section>
        <SectionHead label="By status" />
        {/* Status is the one place an ink identifies something, so every chip is
            printed with its name next to it — never colour on its own. */}
        <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
          {STATUS_ORDER.map((key) => (
            <div key={key} className="border-t-[3px] pt-3" style={{ borderColor: statusInk(key) }}>
              <p className="fs-narrow text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted">
                {STATUSES[key].label}
              </p>
              <p className="tabular mt-1.5 text-3xl font-bold leading-none text-ink">
                {stats.byStatus[key]}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
