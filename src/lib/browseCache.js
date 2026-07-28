// ---------------------------------------------------------------------------
// The ONE place `shelf.browse.v1` is read from / written to.
//
// One entry per sub-tab, not per section: the overview is a single request, so
// refetching all five sections costs exactly what refetching one would. A
// per-section expiry would buy nothing and cost a schedule.
//
// The two exported checks differ in ONE way. `tabUsable` asks "is this fresh
// enough to skip the request", `tabPaintable` asks "may this go on screen while
// the request runs". Both enforce the identity checks — an entry fetched under
// the other adult setting is not stale, it is wrong, and it never paints.
// ---------------------------------------------------------------------------

export const BROWSE_KEY = 'shelf.browse.v1'
const CURRENT_VERSION = 1

export const TAB_TTL = 6 * 60 * 60 * 1000

export function emptyCache() {
  return { version: CURRENT_VERSION, anime: null, manga: null }
}

export function loadCache() {
  try {
    const raw = localStorage.getItem(BROWSE_KEY)
    if (!raw) return emptyCache()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || parsed.version !== CURRENT_VERSION) {
      return emptyCache()
    }
    return { ...emptyCache(), ...parsed }
  } catch (err) {
    console.error('[browse] failed to load cache, starting fresh:', err)
    return emptyCache()
  }
}

export function saveCache(cache) {
  try {
    localStorage.setItem(BROWSE_KEY, JSON.stringify(cache))
    return true
  } catch (err) {
    console.error('[browse] failed to save cache:', err)
    return false
  }
}

/**
 * Everything that makes a cached tab *wrong* rather than merely old. Manga has
 * no season, so a caller that passes no seasonKey is not season-checked.
 */
function identityHolds(entry, { allowAdult, seasonKey }) {
  if (!entry) return false
  if (entry.adult !== Boolean(allowAdult)) return false
  if (seasonKey !== undefined && entry.seasonKey !== seasonKey) return false
  return true
}

export function tabUsable(cache, tab, identity, now = Date.now()) {
  const entry = cache?.[tab]
  if (!identityHolds(entry, identity)) return null
  if (typeof entry.fetchedAt !== 'number' || now - entry.fetchedAt >= TAB_TTL) return null
  return entry
}

export function tabPaintable(cache, tab, identity) {
  const entry = cache?.[tab]
  return identityHolds(entry, identity) ? entry : null
}
