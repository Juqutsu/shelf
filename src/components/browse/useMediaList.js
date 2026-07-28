import { useCallback, useEffect, useState } from 'react'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { fetchList } from '../../lib/browse.js'

/**
 * One section's full list. Not cached: filters × sort × page is unbounded and
 * does not belong in localStorage.
 *
 * Pages accumulate; changing any filter resets to page 1 and empties the
 * accumulator. `serialised` is what detects that — comparing the filters object
 * by reference would reset on every render, and comparing it by key would miss
 * a value change.
 */
export function useMediaList({ tab, section, filters }) {
  const { prefs } = usePrefs()
  const allowAdult = Boolean(prefs.allowAdult)
  const serialised = JSON.stringify(filters ?? {})

  // A list page is identified by its TAB as well as its section: `trending`,
  // `popular` and `top` are section keys on both sub-tabs, so a key without the
  // tab lets an anime accumulator survive into a manga list and append to it.
  const key = `${tab ?? ''}|${section?.key ?? ''}|${serialised}|${allowAdult}`

  const EMPTY = { media: [], status: 'loading', hasNextPage: false, total: 0 }
  const [req, setReq] = useState({ key, page: 1, attempt: 0 })
  const [state, setState] = useState(EMPTY)

  // Adjusting state during render — React's own answer to "props changed, reset
  // derived state". Doing this in an effect instead causes two bugs at once:
  // the effect that fetches would first run with the PREVIOUS page number
  // against the NEW filters, and then run again after the reset lands. One
  // wasted request and one wrong one.
  if (req.key !== key) {
    setReq({ key, page: 1, attempt: 0 })
    setState(EMPTY)
  }

  useEffect(() => {
    if (!section || req.key !== key) return undefined
    const ac = new AbortController()
    const { page } = req

    setState((s) => ({ ...s, status: page === 1 ? 'loading' : 'loadingMore' }))

    fetchList({ section, filters, page }, allowAdult, ac.signal)
      .then(({ media, hasNextPage, total }) => {
        if (ac.signal.aborted) return
        setState((s) => ({
          media: page === 1 ? media : [...s.media, ...media],
          status: 'ready',
          hasNextPage,
          total,
        }))
      })
      .catch(() => {
        if (ac.signal.aborted) return
        // A failed page 2 must not throw away page 1.
        setState((s) => ({ ...s, status: s.media.length ? 'errorMore' : 'error' }))
      })
    return () => ac.abort()
    // `filters` and `allowAdult` are read inside but not listed: both are folded
    // into `key`, and `req` cannot survive a key change.
  }, [section, req, key])

  const loadMore = useCallback(() => {
    setReq((r) => ({ ...r, page: r.page + 1 }))
  }, [])

  const retry = useCallback(() => {
    setReq((r) => ({ ...r, attempt: r.attempt + 1 }))
  }, [])

  return { ...state, loadMore, retry }
}
