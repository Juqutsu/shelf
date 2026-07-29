// ---------------------------------------------------------------------------
// The ten sections of Browse, written down once. Both the overview query and
// the list page are generated from this file, so a section is added by adding a
// row here – never by editing a query.
//
// `display` says how a section is laid out, and it means the same thing on the
// overview and on the list page. 'rank' sets the section as type, because the
// order is the information: trending and top 100. 'grid' prints covers, because
// the other six are sets, and numbering a set is decoration.
//
// This replaces a pair of flags — `ranked` and `listLayout` — that could
// disagree with each other, and did: trending declared its rank informative and
// then rendered as an unordered wall of covers on both pages.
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
  display: 'grid',
  args,
  ...extra,
})

const RANKED = { display: 'rank' }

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
    section('top', 'Top 100 anime', 'SCORE_DESC', () => ({ type: 'ANIME' }), RANKED),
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
    section('top', 'Top 100 manga', 'SCORE_DESC', () => ({ type: 'MANGA' }), RANKED),
  ],
}

/**
 * The sort, in words a reader owns rather than an enum they do not.
 *
 * The list page used to derive this with `sort.replace('_DESC', '')`, which
 * happens to read cleanly for the three sorts in use and would leak an
 * underscore the moment a fourth arrived. Naming them is cheaper than
 * remembering that.
 */
const SORT_LABEL = {
  TRENDING_DESC: 'trending',
  POPULARITY_DESC: 'popularity',
  SCORE_DESC: 'score',
}

export function sortLabel(sort) {
  return SORT_LABEL[sort] ?? sort.replace(/_DESC$/, '').toLowerCase().replace(/_/g, ' ')
}

export function findSection(tab, key) {
  return SECTIONS[tab]?.find((s) => s.key === key) ?? null
}
