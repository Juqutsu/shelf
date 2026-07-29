import { useLibrary } from '../../context/LibraryContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'

/**
 * The library-card stamp. The masthead already sets a mono line under the
 * wordmark ("24 VOLUMES"); signed in, that line also records when the shelf was
 * last stamped — the way the card in the back of a library book does. No badge,
 * no spinner ring.
 *
 * The component renders its own leading separator so the masthead can drop it in
 * without knowing whether it will show anything.
 */
function Stamp({ children, className = '' }) {
  return <span className={className}> · {children}</span>
}

export function SyncStamp() {
  const { user, status } = useAuth()
  const { syncState, lastSyncedAt, pendingCount, syncNow } = useLibrary()

  if (!user) {
    if (status === 'expired') return <Stamp className="text-riso-text">SESSION EXPIRED</Stamp>
    return null
  }

  if (syncState === 'syncing') return <Stamp>SYNCING…</Stamp>

  if (syncState === 'offline') {
    return <Stamp>OFFLINE{pendingCount > 0 ? ` · ${pendingCount} PENDING` : ''}</Stamp>
  }

  if (syncState === 'error') {
    return (
      <Stamp>
        <button onClick={syncNow} className="text-riso-text underline underline-offset-2">
          SYNC FAILED
        </button>
      </Stamp>
    )
  }

  if (!lastSyncedAt) return <Stamp>SYNCED</Stamp>

  const time = new Date(lastSyncedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
  return <Stamp>SYNCED {time}</Stamp>
}
