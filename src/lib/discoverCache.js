// ---------------------------------------------------------------------------
// The ONE place `shelf.discover.v1` is read from / written to.
//
// Discover's promise is the same one the shelf makes: paint before asking the
// network anything. Each strand therefore carries the moment it was fetched and
// whatever else could make it wrong later — the adult preference it was fetched
// under, the season it describes, the seed it came from, the shelf it was
// computed against. A strand that fails any of those is simply not usable, and
// the caller refetches.
// ---------------------------------------------------------------------------

export const DISCOVER_KEY = 'shelf.discover.v1'
const CURRENT_VERSION = 1

const HOUR = 60 * 60 * 1000

// Trending genuinely moves within a day; the rest does not.
export const TTL = {
  trending: 6 * HOUR,
  season: 24 * HOUR,
  reco: 24 * HOUR,
  sequels: 24 * HOUR,
}

export function emptyCache() {
  return {
    version: CURRENT_VERSION,
    trending: null,
    season: null,
    reco: null,
    sequels: null,
    dismissed: [],
  }
}

/**
 * Load the Discover cache. Never throws: anything unreadable, or written by a
 * different version, yields an empty cache. A missing cache costs four requests;
 * a thrown error costs the page.
 */
export function loadCache() {
  try {
    const raw = localStorage.getItem(DISCOVER_KEY)
    if (!raw) return emptyCache()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || parsed.version !== CURRENT_VERSION) {
      return emptyCache()
    }
    return {
      ...emptyCache(),
      ...parsed,
      dismissed: Array.isArray(parsed.dismissed) ? parsed.dismissed.map(String) : [],
    }
  } catch (err) {
    console.error('[discover] failed to load cache, starting fresh:', err)
    return emptyCache()
  }
}

export function saveCache(cache) {
  try {
    localStorage.setItem(DISCOVER_KEY, JSON.stringify(cache))
    return true
  } catch (err) {
    console.error('[discover] failed to save cache:', err)
    return false
  }
}

/**
 * A stable fingerprint of the shelf ids the sequel scan was run against.
 * Counting entries is not enough: removing one title and adding another leaves
 * the count identical while the answer changes completely.
 */
export function shelfHash(ids) {
  const joined = [...ids].map(String).sort().join(',')
  let h = 5381
  for (let i = 0; i < joined.length; i += 1) {
    h = ((h << 5) + h + joined.charCodeAt(i)) | 0
  }
  return String(h)
}

// `now` is injectable throughout so the tests never depend on the clock.
function fresh(strand, ttl, now) {
  return Boolean(strand) && typeof strand.fetchedAt === 'number' && now - strand.fetchedAt < ttl
}

export function trendingUsable(cache, allowAdult, now = Date.now()) {
  const s = cache?.trending
  if (!fresh(s, TTL.trending, now)) return null
  return s.adult === Boolean(allowAdult) ? s : null
}

export function seasonUsable(cache, key, allowAdult, now = Date.now()) {
  const s = cache?.season
  if (!fresh(s, TTL.season, now)) return null
  if (s.key !== key) return null
  return s.adult === Boolean(allowAdult) ? s : null
}

export function recoUsable(cache, seedId, now = Date.now()) {
  const s = cache?.reco
  if (!fresh(s, TTL.reco, now)) return null
  return s.seedId === seedId ? s : null
}

export function sequelsUsable(cache, hash, now = Date.now()) {
  const s = cache?.sequels
  if (!fresh(s, TTL.sequels, now)) return null
  return s.shelfHash === hash ? s : null
}
