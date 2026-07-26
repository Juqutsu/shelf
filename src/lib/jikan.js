// ---------------------------------------------------------------------------
// Jikan (unofficial MyAnimeList REST API) — used ONLY as a fallback lookup when
// AniList returns nothing for a search term. We normalize Jikan's shape into the
// same fields our UI expects from AniList so result cards render identically.
//
// Jikan is rate limited (~3 req/s, 60/min); since we only call it as a fallback
// on empty AniList results, a single request per search is plenty.
// ---------------------------------------------------------------------------

const BASE = 'https://api.jikan.moe/v4'

/**
 * Fallback search. `isAnime` decides which Jikan endpoint we hit. Returns objects
 * shaped like AniList media (id prefixed to avoid colliding with AniList ids).
 */
export async function jikanSearch(term, isAnime, signal, allowAdult = false) {
  const trimmed = (term || '').trim()
  if (!trimmed) return []

  const kind = isAnime ? 'anime' : 'manga'
  const url =
    `${BASE}/${kind}?q=${encodeURIComponent(trimmed)}&limit=12` +
    (allowAdult ? '' : '&sfw=true')

  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Jikan request failed (${res.status})`)
  const json = await res.json()

  return (json.data ?? []).map((item) => normalize(item, isAnime))
}

// Map a Jikan record onto the AniList-ish media shape used across the app.
function normalize(item, isAnime) {
  return {
    // Namespaced id so a Jikan entry can't clash with an AniList entry in the library.
    id: `mal-${item.mal_id}`,
    malId: item.mal_id,
    source: 'jikan',
    type: isAnime ? 'ANIME' : 'MANGA',
    // Jikan has no countryOfOrigin; assume JP (its catalog is MAL-centric).
    countryOfOrigin: 'JP',
    title: {
      romaji: item.title,
      english: item.title_english || item.title,
      native: item.title_japanese || null,
    },
    coverImage: {
      large: item.images?.jpg?.image_url,
      extraLarge: item.images?.jpg?.large_image_url || item.images?.jpg?.image_url,
      color: null,
    },
    bannerImage: null,
    format: item.type || null,
    status: mapStatus(item.status),
    seasonYear: item.year || item.published?.prop?.from?.year || null,
    startDate: { year: item.year || item.published?.prop?.from?.year || null },
    episodes: item.episodes ?? null,
    chapters: item.chapters ?? null,
    averageScore: item.score ? Math.round(item.score * 10) : null,
    genres: (item.genres ?? []).map((g) => g.name),
    description: item.synopsis || '',
  }
}

// Normalize Jikan status strings to AniList-style RELEASING/FINISHED tokens.
function mapStatus(status) {
  if (!status) return null
  const s = status.toLowerCase()
  if (s.includes('publishing') || s.includes('airing') || s.includes('ongoing')) return 'RELEASING'
  if (s.includes('finished') || s.includes('complete')) return 'FINISHED'
  return status.toUpperCase()
}
