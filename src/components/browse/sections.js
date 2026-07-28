// ---------------------------------------------------------------------------
// The ten sections of Browse, written down once. Both the overview query and
// the list page are generated from this file, so a section is added by adding a
// row here – never by editing a query.
//
// `ranked` prints the obi with the rank on it, and is true only where the
// number is information: trending and top 100. The other six are sets, and
// numbering a set is decoration.
// ---------------------------------------------------------------------------

import { currentSeason, nextSeason } from '../discover/season.js'

/** Everything the argument builders need about the calendar, resolved once. */
export function sectionDates(date = new Date()) {
  const now = currentSeason(date)
  const then = nextSeason(date)
  return {
    season: now.season,
    seasonYear: now.seasonYear,
    next: then.season,
    nextYear: then.seasonYear,
  }
}

const section = (key, label, sort, args, extra = {}) => ({
  key,
  label,
  sort,
  ranked: false,
  listLayout: 'grid',
  args,
  ...extra,
})

const RANKED = { ranked: true }
const RANKED_LIST = { ranked: true, listLayout: 'rank' }

export const SECTIONS = {
  anime: [
    section('trending', 'Trending now', 'TRENDING_DESC', () => ({ type: 'ANIME' }), RANKED),
    section('season', 'Popular this season', 'POPULARITY_DESC', (d) => ({
      type: 'ANIME',
      season: d.season,
      seasonYear: d.seasonYear,
    })),
    section('upcoming', 'Upcoming next season', 'POPULARITY_DESC', (d) => ({
      type: 'ANIME',
      season: d.next,
      seasonYear: d.nextYear,
    })),
    section('popular', 'All time popular', 'POPULARITY_DESC', () => ({ type: 'ANIME' })),
    section('top', 'Top 100 anime', 'SCORE_DESC', () => ({ type: 'ANIME' }), RANKED_LIST),
  ],
  manga: [
    section('trending', 'Trending now', 'TRENDING_DESC', () => ({ type: 'MANGA' }), RANKED),
    section('manhwa', 'Popular manhwa', 'POPULARITY_DESC', () => ({
      type: 'MANGA',
      countryOfOrigin: 'KR',
    })),
    section('manhua', 'Popular manhua', 'POPULARITY_DESC', () => ({
      type: 'MANGA',
      countryOfOrigin: 'CN',
    })),
    section('popular', 'All time popular', 'POPULARITY_DESC', () => ({ type: 'MANGA' })),
    section('top', 'Top 100 manga', 'SCORE_DESC', () => ({ type: 'MANGA' }), RANKED_LIST),
  ],
}

export function findSection(tab, key) {
  return SECTIONS[tab]?.find((s) => s.key === key) ?? null
}
