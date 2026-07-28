import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { fetchOverview } from '../../lib/browse.js'
import { loadCache, saveCache, tabPaintable, tabUsable } from '../../lib/browseCache.js'
import { currentSeason, seasonKey } from '../discover/season.js'

/**
 * One sub-tab's worth of Browse. It is a single request, so it is a single
 * state — there is no per-section loading, because there is no per-section
 * request to wait on.
 *
 * Painted stale-first: whatever the cache holds goes up immediately and a
 * refetch replaces it when it lands. `tabPaintable` — not a looser check — is
 * what guards that paint, so cached media from the other adult setting never
 * reaches the screen.
 */
export function useBrowse(tab) {
  const { prefs } = usePrefs()
  const allowAdult = Boolean(prefs.allowAdult)

  const cacheRef = useRef(null)
  if (cacheRef.current === null) cacheRef.current = loadCache()

  // Manga has no season, so it is not season-checked. Passing undefined is how
  // browseCache is told to skip that check.
  const identity = useMemo(
    () => ({
      allowAdult,
      seasonKey: tab === 'anime' ? seasonKey(currentSeason()) : undefined,
    }),
    [allowAdult, tab]
  )

  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const [state, setState] = useState(() => initial(cacheRef.current, tab, identity))

  // The tab and the adult flag both change what is on screen, so a switch must
  // re-derive from the cache rather than keep painting the previous tab.
  useEffect(() => {
    setState(initial(cacheRef.current, tab, identity))
  }, [tab, identity])

  useEffect(() => {
    if (tabUsable(cacheRef.current, tab, identity)) return undefined
    const ac = new AbortController()
    fetchOverview(tab, allowAdult, ac.signal)
      .then((sections) => {
        if (ac.signal.aborted) return
        cacheRef.current = {
          ...cacheRef.current,
          [tab]: {
            fetchedAt: Date.now(),
            adult: allowAdult,
            seasonKey: identity.seasonKey,
            sections,
          },
        }
        saveCache(cacheRef.current)
        setState({ status: 'ready', sections, stale: false })
      })
      .catch(() => {
        if (ac.signal.aborted) return
        setState((current) =>
          Object.keys(current.sections).length
            ? { ...current, stale: true }
            : { status: 'error', sections: {}, stale: false }
        )
      })
    return () => ac.abort()
  }, [tab, allowAdult, identity, attempt])

  return { ...state, retry }
}

/** Fresh cache renders ready; stale-but-valid renders ready and marked stale. */
function initial(cache, tab, identity) {
  if (tabUsable(cache, tab, identity)) {
    return { status: 'ready', sections: cache[tab].sections, stale: false }
  }
  const paintable = tabPaintable(cache, tab, identity)
  if (paintable?.sections && Object.keys(paintable.sections).length) {
    return { status: 'ready', sections: paintable.sections, stale: true }
  }
  return { status: 'loading', sections: {}, stale: false }
}
