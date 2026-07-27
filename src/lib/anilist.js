// ---------------------------------------------------------------------------
// AniList GraphQL client. AniList is our primary data source: it has strong
// coverage of manhwa/manhua (cultivation & murim titles included) plus anime,
// and it exposes countryOfOrigin so we can derive JP/KR/CN badges.
//
// Endpoint: https://graphql.anilist.co  (no API key required)
// Rate limit: ~90 requests/minute. We serialize requests through a small queue
// with a minimum spacing between calls, and honor 429 Retry-After headers.
// ---------------------------------------------------------------------------

const ENDPOINT = 'https://graphql.anilist.co'

// Minimum gap between outgoing requests. 90/min ≈ one every 667ms; we pace a
// touch slower to stay comfortably under the ceiling.
const MIN_SPACING_MS = 700

// ---- Request queue ---------------------------------------------------------
// All calls funnel through here so we never fire two requests at once and we can
// globally back off when AniList tells us to (429). `onThrottle` lets the UI
// surface a friendly "slowing down…" state instead of an error.

let lastRequestAt = 0
let backoffUntil = 0
let chain = Promise.resolve()
const throttleListeners = new Set()

export function onThrottle(fn) {
  throttleListeners.add(fn)
  return () => throttleListeners.delete(fn)
}

function emitThrottle(seconds) {
  throttleListeners.forEach((fn) => {
    try {
      fn(seconds)
    } catch {
      /* listener errors are non-fatal */
    }
  })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Run a GraphQL request against AniList through the shared queue.
 *
 * Everything the app sends must come through here. The queue is what enforces
 * the minimum spacing and the global 429 backoff, so a caller that fetches
 * directly does not merely bypass a helper — it removes the rate limiting for
 * every other caller too.
 */
export function gql(query, variables, signal) {
  const run = async () => {
    // Respect any active backoff from a prior 429.
    const now = Date.now()
    if (backoffUntil > now) await sleep(backoffUntil - now)

    // Enforce minimum spacing between consecutive requests.
    const since = Date.now() - lastRequestAt
    if (since < MIN_SPACING_MS) await sleep(MIN_SPACING_MS - since)

    lastRequestAt = Date.now()
    return doFetch(query, variables, signal)
  }

  // Serialize onto the chain, but don't let one failure break the chain for the
  // next caller.
  const result = chain.then(run, run)
  chain = result.catch(() => {})
  return result
}

async function doFetch(query, variables, signal) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal,
  })

  // Rate limited: read Retry-After, arm the global backoff, notify UI, retry once.
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('Retry-After')) || 60
    backoffUntil = Date.now() + retryAfter * 1000
    emitThrottle(retryAfter)
    await sleep(retryAfter * 1000)
    return doFetch(query, variables, signal)
  }

  if (!res.ok) {
    throw new Error(`AniList request failed (${res.status})`)
  }

  const json = await res.json()
  if (json.errors?.length) {
    throw new Error(json.errors[0]?.message || 'AniList returned an error')
  }
  return json.data
}

// ---- Queries ---------------------------------------------------------------

// SEARCH: a page of media matching `search`. `type` narrows to ANIME or MANGA
// (manhwa/manhua are MANGA under the hood — we filter by country client-side).
// We request only the fields the result cards + detail preview need.
//
// IMPORTANT: AniList treats an explicitly-null `type:` argument as "match
// nothing" (a null variable is NOT the same as an absent argument). So we keep
// two variants: one that passes `type`, and one that omits it entirely for the
// "all types" search. `searchQuery(hasType)` returns the right string.
// The field set every list-shaped query asks for — search results, trending,
// the season grid, recommendations. Shared so the four cannot drift apart and
// leave one surface missing a badge the others have.
export const MEDIA_FIELDS = /* GraphQL */ `
  id
  type
  countryOfOrigin
  title { romaji english native }
  coverImage { large extraLarge color }
  bannerImage
  format
  status
  seasonYear
  startDate { year }
  episodes
  chapters
  averageScore
  genres
`

function searchQuery(withType, allowAdult) {
  // Absent means "no restriction". `isAdult: true` would return ONLY adult
  // titles, which is not what the preference asks for.
  const adult = allowAdult ? '' : ', isAdult: false'
  return withType
    ? /* GraphQL */ `
        query Search($search: String, $type: MediaType, $page: Int) {
          Page(page: $page, perPage: 18) {
            media(search: $search, type: $type${adult}, sort: SEARCH_MATCH) {
              ${MEDIA_FIELDS}
            }
          }
        }
      `
    : /* GraphQL */ `
        query Search($search: String, $page: Int) {
          Page(page: $page, perPage: 18) {
            media(search: $search${adult}, sort: SEARCH_MATCH) {
              ${MEDIA_FIELDS}
            }
          }
        }
      `
}

// DETAIL: everything the modal shows for a single title — full description,
// banner, genres, counts, score.
const DETAIL_QUERY = /* GraphQL */ `
  query Detail($id: Int) {
    Media(id: $id) {
      id
      type
      countryOfOrigin
      title { romaji english native }
      description(asHtml: false)
      coverImage { large extraLarge color }
      bannerImage
      format
      status
      seasonYear
      startDate { year }
      episodes
      chapters
      volumes
      averageScore
      meanScore
      popularity
      genres
    }
  }
`

/**
 * Search AniList. `typeFilter` is one of our TYPE keys (MANGA/MANHWA/MANHUA/ANIME)
 * or null for "all". We map it to AniList's MediaType and, for the KR/CN cases,
 * filter the results by countryOfOrigin since AniList can't filter that directly.
 */
export async function searchMedia(term, typeFilter, signal, allowAdult = false) {
  const trimmed = (term || '').trim()
  if (!trimmed) return []

  const mediaType =
    typeFilter === 'ANIME' ? 'ANIME' : typeFilter ? 'MANGA' : null

  // Pick the query variant: with `type` when filtering, without it for "all".
  const variables = mediaType
    ? { search: trimmed, type: mediaType, page: 1 }
    : { search: trimmed, page: 1 }
  const data = await gql(searchQuery(Boolean(mediaType), allowAdult), variables, signal)
  let media = data?.Page?.media ?? []

  // Client-side country narrowing for manhwa (KR) / manhua (CN).
  if (typeFilter === 'MANHWA') media = media.filter((m) => m.countryOfOrigin === 'KR')
  else if (typeFilter === 'MANHUA') media = media.filter((m) => m.countryOfOrigin === 'CN')
  else if (typeFilter === 'MANGA') media = media.filter((m) => m.countryOfOrigin === 'JP')

  return media
}

/**
 * Fetch full detail for one title by AniList id.
 */
export async function fetchDetail(id, signal) {
  const data = await gql(DETAIL_QUERY, { id }, signal)
  return data?.Media ?? null
}
