import { supabase } from '../supabase.js'
import { entryToRow, tombstoneToRow } from './mapping.js'
import { splitBatches } from './outbox.js'

// ---------------------------------------------------------------------------
// Orchestration. The only file in src/lib/sync that touches the network.
//
// Pull is incremental on `server_updated_at`. Push sends whole current entry
// states for queued ids, in two batches: an upsert for live entries and an
// update for tombstones (a tombstone has no title/type/status left to insert).
// ---------------------------------------------------------------------------

const PAGE_SIZE = 500
const CHUNK = 200
const BACKOFF_MS = [2000, 4000, 8000, 16000, 32000, 60000]
const FOCUS_COOLDOWN_MS = 30000
const PUSH_DEBOUNCE_MS = 1500
const MAX_ROW_ATTEMPTS = 3

export function createEngine({
  userId,
  getLibrary,
  getOutbox,
  applyRemoteRows,
  setCursor,
  onState,
}) {
  let stopped = false
  let inFlight = false
  let failures = 0
  let lastFocusPull = 0
  let pushTimer = null
  const rowAttempts = new Map() // media_id → failed attempts, for poison-pill ids

  const setState = (state, extra) => onState?.(state, extra)

  const backoff = () => BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)]

  // ------------------------------------------------------------------ pull
  async function pull() {
    if (!supabase || stopped) return
    let cursor = getLibrary().cursor
    let guard = 0

    for (;;) {
      if (++guard > 200) {
        console.error('[sync] pull exceeded 200 pages; aborting to avoid a hang')
        break
      }

      let query = supabase
        .from('library_entries')
        .select('*')
        .order('server_updated_at', { ascending: true })
        .limit(PAGE_SIZE)

      // A null cursor means a fresh device: no filter at all, i.e. full download.
      // The comparison is >= rather than >: re-merging a row is harmless because
      // the merge is idempotent, whereas skipping one because two writes shared a
      // timestamp would desynchronise the devices permanently.
      if (cursor) query = query.gte('server_updated_at', cursor)

      const { data, error } = await query
      if (error) throw error
      if (!data.length) break

      const nextCursor = data[data.length - 1].server_updated_at
      applyRemoteRows(data, nextCursor)
      if (data.length < PAGE_SIZE) {
        cursor = nextCursor
        break
      }
      if (nextCursor === cursor) {
        // A full page whose rows all share one server_updated_at would return
        // the same page forever, since the cursor comparison is >=.
        console.error('[sync] a full page shares one timestamp; aborting to avoid a loop')
        break
      }
      cursor = nextCursor
    }

    setCursor(cursor)
  }

  // ------------------------------------------------------------------ push
  async function flush() {
    if (!supabase || stopped) return
    const outbox = getOutbox()
    const snapshot = outbox.snapshot()
    if (!snapshot.length) return

    const { entries, tombstones } = getLibrary()
    const { upsertIds, tombstoneIds, orphanIds } = splitBatches(snapshot, entries, tombstones)

    // Build rows defensively: a malformed local entry must not be able to stall
    // the entire queue. entryToRow throws on an invalid timestamp, which a
    // corrupt imported backup can produce.
    const buildable = []
    const unbuildable = []
    for (const id of upsertIds) {
      try {
        buildable.push({ id, row: entryToRow(entries[id], userId) })
      } catch (err) {
        console.error('[sync] dropping unencodable entry', id, err)
        unbuildable.push(id)
      }
    }
    if (unbuildable.length) outbox.drain(unbuildable)

    for (let i = 0; i < buildable.length; i += CHUNK) {
      const chunk = buildable.slice(i, i + CHUNK)
      const rows = chunk.map((item) => item.row)
      const { error } = await supabase
        .from('library_entries')
        .upsert(rows, { onConflict: 'user_id,media_id' })
      if (error) throw tagRows(error, chunk.map((item) => item.id))
    }

    for (const id of tombstoneIds) {
      const row = tombstoneToRow(id, tombstones[id], userId)
      const { error } = await supabase
        .from('library_entries')
        .update({ deleted_at: row.deleted_at, updated_at: row.updated_at })
        .eq('user_id', userId)
        .eq('media_id', row.media_id)
      if (error) throw tagRows(error, [id])
    }

    // Ids in neither map can only come from a bug or a hand-edited blob. Drop
    // them rather than retry them forever.
    if (orphanIds.length) console.warn('[sync] dropping unknown ids from outbox:', orphanIds)

    // Remove exactly what was sent. Ids enqueued mid-flight stay queued.
    outbox.drain(snapshot)
    orphanIds.forEach((id) => rowAttempts.delete(id))
  }

  function tagRows(error, ids) {
    error.shelfRowIds = ids
    return error
  }

  /** A row the server rejects repeatedly must not block the rest of the queue. */
  function quarantine(error) {
    const ids = error?.shelfRowIds ?? []
    const dropped = []
    for (const id of ids) {
      const n = (rowAttempts.get(id) ?? 0) + 1
      rowAttempts.set(id, n)
      if (n >= MAX_ROW_ATTEMPTS) {
        getOutbox().drain([id])
        rowAttempts.delete(id)
        dropped.push(id)
      }
    }
    return dropped
  }

  // ------------------------------------------------------------ orchestration
  async function syncNow() {
    if (!supabase || stopped || inFlight) return
    inFlight = true
    setState('syncing')
    try {
      await flush()
      await pull()
      await flush() // a pull can decide local is newer and re-enqueue ids
      failures = 0
      rowAttempts.clear()
      setState('idle', { at: Date.now() })
    } catch (error) {
      const dropped = quarantine(error)
      failures += 1
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      const status = error?.status ?? error?.code
      const authFailure = status === 401 || status === 403 || status === '42501'
      setState(offline ? 'offline' : 'error', { error, dropped })
      if (authFailure) {
        // 42501 is Postgres's insufficient_privilege, which is what an RLS
        // rejection surfaces as. An auth/RLS rejection will not resolve itself
        // by retrying, so stop instead of looping forever until the next sign-in.
        console.error('[sync] authorisation rejected; stopping until the next sign-in', error)
        return
      }
      if (!offline && !stopped) setTimeout(() => !stopped && syncNow(), backoff())
    } finally {
      inFlight = false
    }
  }

  const schedulePush = () => {
    clearTimeout(pushTimer)
    pushTimer = setTimeout(syncNow, PUSH_DEBOUNCE_MS)
  }

  const onFocus = () => {
    const now = Date.now()
    if (now - lastFocusPull < FOCUS_COOLDOWN_MS) return
    lastFocusPull = now
    syncNow()
  }

  const onOnline = () => {
    failures = 0
    syncNow()
  }

  return {
    pull,
    flush,
    syncNow,
    schedulePush,
    start() {
      window.addEventListener('focus', onFocus)
      window.addEventListener('online', onOnline)
      syncNow()
    },
    stop() {
      stopped = true
      clearTimeout(pushTimer)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
    },
  }
}
