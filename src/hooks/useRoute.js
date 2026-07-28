import { useCallback, useEffect, useState } from 'react'
import { formatHash, parseHash } from '../lib/route.js'

/**
 * The one place the app reads and writes `window.location.hash`. Everything
 * else works in route objects, which are plain data and testable without a DOM.
 *
 * Writing the hash is deliberately *not* followed by a setState: assigning to
 * location.hash fires `hashchange`, and the listener below is what updates the
 * route. One code path in, one out, so the back button and a click through the
 * navbar cannot disagree.
 */
export function useRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))

  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback((target) => {
    const next = typeof target === 'string' ? target : formatHash(target)
    if (next === window.location.hash) return
    window.location.hash = next
  }, [])

  return { route, navigate }
}
