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
