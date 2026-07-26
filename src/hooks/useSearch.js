import { useEffect, useRef, useState } from 'react'
import { useDebounce } from './useDebounce.js'
import { searchMedia } from '../lib/anilist.js'
import { jikanSearch } from '../lib/jikan.js'

/**
 * Debounced AniList search with a Jikan fallback and full request lifecycle:
 * loading, error, and stale-request cancellation via AbortController.
 *
 * @param term       raw search string from the input
 * @param typeFilter one of our TYPE keys or null for "all"
 * @param allowAdult whether adult titles are allowed in results
 * @returns { results, loading, error, retry }
 */
export function useSearch(term, typeFilter, allowAdult = false) {
  const debounced = useDebounce(term, 350)
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [nonce, setNonce] = useState(0) // bump to force a retry
  const abortRef = useRef(null)

  useEffect(() => {
    const q = debounced.trim()

    // Cancel any in-flight request before starting/aborting.
    if (abortRef.current) abortRef.current.abort()

    if (!q) {
      setResults([])
      setLoading(false)
      setError(null)
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)

    ;(async () => {
      try {
        let media = await searchMedia(q, typeFilter, controller.signal, allowAdult)

        // Fallback: if AniList found nothing, try Jikan (MyAnimeList) for the
        // same term so obscure titles still surface.
        if (media.length === 0) {
          try {
            media = await jikanSearch(q, typeFilter === 'ANIME', controller.signal, allowAdult)
          } catch {
            /* fallback is best-effort; ignore its failures */
          }
        }

        if (!controller.signal.aborted) {
          setResults(media)
          setLoading(false)
        }
      } catch (err) {
        if (controller.signal.aborted || err.name === 'AbortError') return
        setError(err.message || 'Search failed')
        setLoading(false)
      }
    })()

    return () => controller.abort()
  }, [debounced, typeFilter, nonce, allowAdult])

  return { results, loading, error, retry: () => setNonce((n) => n + 1) }
}
