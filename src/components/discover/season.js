// ---------------------------------------------------------------------------
// Which anime season is it? AniList buckets titles into four seasons per year,
// and the only awkward part is December: it belongs to the winter season that
// carries the FOLLOWING year's label, so December 2026 is Winter 2027.
// ---------------------------------------------------------------------------

/**
 * The season a date falls in, in AniList's own vocabulary.
 * `date` is injectable so callers and tests never depend on the clock.
 */
export function currentSeason(date = new Date()) {
  const month = date.getMonth() // 0 = January
  const year = date.getFullYear()

  if (month === 11) return { season: 'WINTER', seasonYear: year + 1 }
  if (month <= 1) return { season: 'WINTER', seasonYear: year }
  if (month <= 4) return { season: 'SPRING', seasonYear: year }
  if (month <= 7) return { season: 'SUMMER', seasonYear: year }
  return { season: 'FALL', seasonYear: year }
}

/** The cache key for a season. Changing season invalidates the cached grid. */
export function seasonKey({ season, seasonYear }) {
  return `${season}-${seasonYear}`
}

/** How the season is written on the page. */
export function seasonLabel({ season, seasonYear }) {
  return `${season.charAt(0)}${season.slice(1).toLowerCase()} ${seasonYear}`
}

// AniList's own order. FALL rather than AUTUMN — the enum value is FALL.
const ORDER = ['WINTER', 'SPRING', 'SUMMER', 'FALL']

/**
 * The season after the one the given date falls in. Derived from currentSeason
 * rather than from the month, so the two can never disagree about a boundary.
 * Autumn is the only wrap: its successor is the FOLLOWING year's winter.
 */
export function nextSeason(date = new Date()) {
  const { season, seasonYear } = currentSeason(date)
  const index = ORDER.indexOf(season)
  const wraps = index === ORDER.length - 1
  return {
    season: ORDER[(index + 1) % ORDER.length],
    seasonYear: wraps ? seasonYear + 1 : seasonYear,
  }
}
