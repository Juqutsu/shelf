import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { fetchSeason, fetchTrending } from '../../lib/discover.js'
import {
  loadCache,
  saveCache,
  seasonUsable,
  trendingUsable,
} from '../../lib/discoverCache.js'
import { currentSeason, seasonKey } from './season.js'

/**
 * Discover's data. One hook owns every strand so the components below it can
 * stay dumb, and so the cache is read exactly once per mount.
 *
 * Each strand is painted stale-first: whatever is in the cache goes on screen
 * immediately, and a refetch only replaces it once it lands. A strand that
 * fails while holding stale content keeps showing it — old trending is worth
 * more than an error message.
 */
export function useDiscover() {
  const { prefs } = usePrefs()
  const allowAdult = Boolean(prefs.allowAdult)

  // The cache is read once and then owned by this hook for the mount's life.
  const cacheRef = useRef(null)
  if (cacheRef.current === null) cacheRef.current = loadCache()

  const persist = useCallback((patch) => {
    cacheRef.current = { ...cacheRef.current, ...patch }
    saveCache(cacheRef.current)
  }, [])

  const season = useMemo(() => currentSeason(), [])
  const key = seasonKey(season)

  // A manual bump forces the effects to run again after an error.
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const [trending, setTrending] = useState(() => {
    const cached = cacheRef.current.trending
    // The stale fallback has to pass the same identity check the fresh check
    // enforces — media cached under the other adult setting is not stale, it
    // is wrong, and painting it would leak adult content past the toggle for
    // however long the refetch takes to land.
    const usable = cached?.adult === allowAdult ? cached : null
    return initialStrand(trendingUsable(cacheRef.current, allowAdult), usable)
  })
  const [seasonList, setSeasonList] = useState(() => {
    const cached = cacheRef.current.season
    // Same reasoning as trending's fallback above, plus season's own identity:
    // cached media for a different season, or fetched under a different adult
    // setting, is not stale, it is wrong.
    const usable = cached?.key === key && cached?.adult === allowAdult ? cached : null
    return initialStrand(seasonUsable(cacheRef.current, key, allowAdult), usable)
  })

  useEffect(() => {
    if (trendingUsable(cacheRef.current, allowAdult)) return undefined
    const ac = new AbortController()
    fetchTrending(allowAdult, ac.signal)
      .then((media) => {
        if (ac.signal.aborted) return
        persist({ trending: { fetchedAt: Date.now(), adult: allowAdult, media } })
        setTrending({ status: 'ready', media, stale: false })
      })
      .catch(() => {
        if (ac.signal.aborted) return
        setTrending(onFailure)
      })
    return () => ac.abort()
  }, [allowAdult, persist, attempt])

  useEffect(() => {
    if (seasonUsable(cacheRef.current, key, allowAdult)) return undefined
    const ac = new AbortController()
    fetchSeason(season, allowAdult, ac.signal)
      .then((media) => {
        if (ac.signal.aborted) return
        persist({ season: { fetchedAt: Date.now(), adult: allowAdult, key, media } })
        setSeasonList({ status: 'ready', media, stale: false })
      })
      .catch(() => {
        if (ac.signal.aborted) return
        setSeasonList(onFailure)
      })
    return () => ac.abort()
  }, [season, key, allowAdult, persist, attempt])

  return {
    season,
    trending: { ...trending, retry },
    seasonList: { ...seasonList, retry },
  }
}

/**
 * Where a strand starts on mount: fresh cache renders as ready, expired cache
 * renders as ready-but-stale, nothing at all renders as loading.
 */
function initialStrand(freshHit, cached) {
  if (freshHit) return { status: 'ready', media: freshHit.media, stale: false }
  if (cached?.media?.length) return { status: 'ready', media: cached.media, stale: true }
  return { status: 'loading', media: [], stale: false }
}

/** A failed refetch must not throw away content we already had. */
function onFailure(current) {
  return current.media.length
    ? { ...current, stale: true }
    : { status: 'error', media: [], stale: false }
}
