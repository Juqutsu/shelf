import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { toast as sonner } from 'sonner'
import {
  loadLibrary,
  saveLibrary,
  exportLibrary,
  importLibraryFile,
  emptyLibrary,
  loadOutbox,
  saveOutbox,
  clearAllLocal,
} from '../lib/storage.js'
import { createOutbox } from '../lib/sync/outbox.js'
import { mergeLibrary } from '../lib/sync/merge.js'
import { createEngine } from '../lib/sync/engine.js'
import { deriveType, bestTitle } from '../lib/types.js'
import { useAuth } from './AuthContext.jsx'
import { usePrefs } from './PreferencesContext.jsx'
import { supabase } from '../lib/supabase.js'

// ---------------------------------------------------------------------------
// LibraryContext: the single source of truth for everything the user has saved.
// All mutations go through the reducer here, and every state change is persisted
// to localStorage. Components never touch storage directly — they call actions.
// ---------------------------------------------------------------------------

const LibraryContext = createContext(null)

// A monotonic-ish timestamp. Real Date is fine in the browser runtime.
const now = () => Date.now()

// Clamp progress to [0, total] (or just >= 0 when total is unknown).
function clampProgress(value, total) {
  const v = Math.max(0, Math.floor(Number(value) || 0))
  if (total && total > 0) return Math.min(v, total)
  return v
}

// Exported for tests: it is a pure function of (state, action) and is where
// the tombstone rules actually live.
export function reducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const { media, status } = action
      const id = media.id
      if (state.entries[id]) return state // already in library — no-op

      const typeKey = deriveType(media)
      const total = typeKey === 'ANIME' ? media.episodes : media.chapters

      const entry = {
        id,
        source: media.source || 'anilist',
        malId: media.malId || null,
        type: typeKey,
        title: bestTitle(media.title),
        coverImage: media.coverImage?.extraLarge || media.coverImage?.large || null,
        bannerImage: media.bannerImage || null,
        color: media.coverImage?.color || null,
        totalUnits: total || null,
        format: media.format || null,
        releaseStatus: media.status || null,
        genres: media.genres || [],
        averageScore: media.averageScore || null,
        year: media.seasonYear || media.startDate?.year || null,
        // user-owned fields
        status,
        progress: status === 'COMPLETED' && total ? total : 0,
        score: 0,
        notes: '',
        addedAt: now(),
        updatedAt: now(),
      }
      // Re-adding a previously removed id must clear its tombstone — otherwise
      // it lingers in localStorage and in exported backups forever.
      const nextTombstones = { ...state.tombstones }
      delete nextTombstones[id]
      return { ...state, entries: { ...state.entries, [id]: entry }, tombstones: nextTombstones }
    }

    case 'REMOVE': {
      const next = { ...state.entries }
      delete next[action.id]
      // A tombstone, not just a deletion: without it the next pull from another
      // device happily resurrects what was deleted here.
      return {
        ...state,
        entries: next,
        tombstones: { ...state.tombstones, [action.id]: now() },
      }
    }

    case 'CLEAR_SHELF': {
      // Tombstones for everything, not a bare wipe: a hard delete would leave
      // other devices holding the entries, and their next push would put the
      // whole shelf back.
      const stamp = now()
      const tombstones = { ...state.tombstones }
      for (const id of Object.keys(state.entries)) tombstones[id] = stamp
      return { ...state, entries: {}, tombstones }
    }

    case 'SET_PROGRESS': {
      const entry = state.entries[action.id]
      if (!entry) return state
      const progress = clampProgress(action.progress, entry.totalUnits)

      // Auto-status: reaching the total marks it Completed; nudging a Completed
      // item back below its total returns it to Reading/Watching. Both halves
      // are governed by the same preference — turning it off must not leave
      // the demotion running, or progress edits would still move the status.
      let status = entry.status
      if (action.autoComplete !== false) {
        if (entry.totalUnits && progress >= entry.totalUnits) status = 'COMPLETED'
        else if (entry.status === 'COMPLETED' && progress < entry.totalUnits) status = 'CURRENT'
      }

      return patch(state, action.id, { progress, status, updatedAt: now() })
    }

    case 'SET_STATUS': {
      const entry = state.entries[action.id]
      if (!entry) return state
      // Moving to Completed fills progress to the total (when known).
      const progress =
        action.status === 'COMPLETED' && entry.totalUnits ? entry.totalUnits : entry.progress
      return patch(state, action.id, { status: action.status, progress, updatedAt: now() })
    }

    case 'SET_SCORE':
      return patch(state, action.id, { score: action.score, updatedAt: now() })

    case 'SET_NOTES':
      return patch(state, action.id, { notes: action.notes, updatedAt: now() })

    case 'REPLACE_ALL':
      return action.library

    case 'MERGE_REMOTE': {
      const { entries, tombstones } = mergeLibrary(state, action.rows)
      return { ...state, entries, tombstones, cursor: action.cursor ?? state.cursor }
    }

    case 'SET_CURSOR':
      return { ...state, cursor: action.cursor }

    case 'SET_USER_ID':
      return { ...state, userId: action.userId }

    case 'RESET_LOCAL':
      return emptyLibrary()

    default:
      return state
  }
}

// Small helper: shallow-merge fields into a single entry.
function patch(state, id, fields) {
  const entry = state.entries[id]
  if (!entry) return state
  return { ...state, entries: { ...state.entries, [id]: { ...entry, ...fields } } }
}

export function LibraryProvider({ children }) {
  const { user } = useAuth()
  const { prefs } = usePrefs()
  const [syncState, setSyncState] = useState('idle')
  const [lastSyncedAt, setLastSyncedAt] = useState(null)
  const engineRef = useRef(null)
  // Bumped by `resetDevice` to ask for a refill once the reset has committed.
  const [resetNonce, setResetNonce] = useState(0)

  // Lazy init: hydrate from localStorage exactly once on mount.
  const [state, dispatch] = useReducer(reducer, null, loadLibrary)

  // applyRemoteRows needs the current state without re-creating itself on every
  // change, so a ref tracks it in parallel with the reducer state.
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  // One outbox per provider instance, seeded from localStorage so changes made
  // before a reload are not lost. Persisting on every change is cheap: it is a
  // short array of ids, not the library.
  const outboxRef = useRef(null)
  if (!outboxRef.current) {
    outboxRef.current = createOutbox({
      initial: loadOutbox(),
      onChange: (ids) => {
        saveOutbox(ids)
        setPendingCount(ids.length)
      },
    })
  }
  const outbox = outboxRef.current
  const [pendingCount, setPendingCount] = useState(() => loadOutbox().length)

  // Set only when both the guest shelf and the account shelf have entries —
  // the one case ambiguous enough to need a human decision. Null otherwise.
  const [reconcile, setReconcile] = useState(null)

  // Persist on every change. storage.saveLibrary swallows its own errors.
  useEffect(() => {
    saveLibrary(state)
  }, [state])

  // ---- Actions (stable identities) ----
  const enqueue = useCallback((id) => outbox.add(id), [outbox])

  const addEntry = useCallback(
    (media, status) => {
      dispatch({ type: 'ADD', media, status })
      enqueue(media.id)
      // One nudge, ever. Never a wall, never repeated.
      if (!user && !localStorage.getItem('shelf.nudge.seen')) {
        localStorage.setItem('shelf.nudge.seen', '1')
        sonner.info('Saved on this device. Sign in to keep it.')
      }
    },
    [enqueue, user],
  )
  const removeEntry = useCallback(
    (id) => {
      dispatch({ type: 'REMOVE', id })
      enqueue(id)
    },
    [enqueue],
  )
  /** Delete every entry. One dispatch and one write for one user intent. */
  const clearShelf = useCallback(() => {
    const ids = Object.keys(stateRef.current.entries)
    dispatch({ type: 'CLEAR_SHELF' })
    if (ids.length) outbox.addMany(ids)
    return ids.length
  }, [outbox])
  const updateProgress = useCallback(
    (id, progress) => {
      dispatch({ type: 'SET_PROGRESS', id, progress, autoComplete: prefs.completeOnLastUnit })
      enqueue(id)
    },
    [enqueue, prefs.completeOnLastUnit],
  )
  const setStatus = useCallback(
    (id, status) => {
      dispatch({ type: 'SET_STATUS', id, status })
      enqueue(id)
    },
    [enqueue],
  )
  const setScore = useCallback(
    (id, score) => {
      dispatch({ type: 'SET_SCORE', id, score })
      enqueue(id)
    },
    [enqueue],
  )
  const setNotes = useCallback(
    (id, notes) => {
      dispatch({ type: 'SET_NOTES', id, notes })
      enqueue(id)
    },
    [enqueue],
  )

  const doExport = useCallback(() => exportLibrary(state), [state])
  const doImport = useCallback(
    async (file) => {
      const library = await importLibraryFile(file)
      dispatch({ type: 'REPLACE_ALL', library })
      outbox.addMany(Object.keys(library.entries))
      return Object.keys(library.entries).length
    },
    [outbox],
  )

  /**
   * Apply a pulled page. Returns the ids the merge decided are newer locally —
   * those must be re-enqueued or the server never learns about them and the two
   * devices disagree forever.
   */
  const applyRemoteRows = useCallback(
    (rows, cursor) => {
      const { pushIds } = mergeLibrary(stateRef.current, rows)
      dispatch({ type: 'MERGE_REMOTE', rows, cursor })
      if (pushIds.length) outbox.addMany(pushIds)
      return pushIds
    },
    [outbox],
  )

  const setCursor = useCallback((cursor) => dispatch({ type: 'SET_CURSOR', cursor }), [])
  const setUserId = useCallback((userId) => dispatch({ type: 'SET_USER_ID', userId }), [])

  /**
   * Wipe the local mirror down to an empty library — entries, tombstones,
   * cursor and `userId` all go.
   *
   * Dropping `userId` is what makes this safe for an explicit sign-out and
   * unsafe for anything that leaves the session running: while a user is
   * signed in, a mirror with `userId: null` is indistinguishable from a guest
   * shelf, and the reconcile effect below will offer a merge dialog the next
   * time it runs. Any caller that resets while still signed in must therefore
   * re-stamp the mirror in the same batch — see `resetDevice`, and the
   * "somebody else's mirror" branch of the reconcile effect. Never call this
   * for an expired session.
   */
  const resetLocal = useCallback(() => {
    outbox.clear()
    dispatch({ type: 'RESET_LOCAL' })
    clearAllLocal()
  }, [outbox])

  /**
   * "Reset this device": throw away the local copy and let the account restore
   * it. Signed out this is exactly `resetLocal`. Signed in, the mirror is
   * immediately re-stamped as belonging to this account, because the session —
   * and with it the sync engine — keeps running, and a mirror holding entries
   * under a null `userId` is precisely the state the reconcile effect reads as
   * "a guest shelf meeting an account shelf". Both dispatches land in one React
   * batch, so no render ever observes the un-stamped mirror.
   *
   * The refill is requested through `resetNonce` rather than by calling
   * `syncNow()` here. The engine reads its cursor from `stateRef`, which only
   * catches up in an effect, so a synchronous call would pull with the
   * pre-reset cursor and fetch nothing — leaving an empty shelf until the next
   * reload, which is exactly what this used to do.
   */
  const resetDevice = useCallback(() => {
    resetLocal()
    if (user) {
      setUserId(user.id)
      setResetNonce((n) => n + 1)
    }
  }, [resetLocal, setUserId, user])

  // Declared after the `stateRef` effect above on purpose: effects run in
  // declaration order, so by the time this one fires the ref already holds the
  // reset state and the pull starts from a null cursor — a full download.
  useEffect(() => {
    if (resetNonce > 0) engineRef.current?.syncNow()
  }, [resetNonce])

  const resolveReconcile = useCallback(
    (choice) => {
      if (choice === 'keep-account') {
        // Drop the guest entries, then pull the account fresh.
        outbox.clear()
        dispatch({ type: 'RESET_LOCAL' })
      } else {
        // Merge: every local entry is a candidate, so queue them all. The merge
        // in the engine's pull decides per entry which side actually wins.
        outbox.addMany(Object.keys(stateRef.current.entries))
      }
      setUserId(user.id)
      setReconcile('resolved')
    },
    [outbox, setUserId, user],
  )

  // Decides, per sign-in, whether the guest shelf and the account shelf need a
  // human decision before the sync engine is allowed to touch either one.
  // `reconcile` is three-valued: null (undecided — engine must not run),
  // 'resolved' (nothing to ask, or the user answered — engine may run), or
  // { needed: true, ... } (the merge dialog is showing). This effect re-runs
  // on every token refresh (supabase-js hands `user` a new object identity
  // roughly hourly), so the already-reconciled guard below is what stops the
  // dialog from reappearing on a normal, already-synced session.
  useEffect(() => {
    if (!user) {
      setReconcile(null)
      return
    }
    if (!supabase) return
    let cancelled = false

    ;(async () => {
      const local = stateRef.current
      const localCount = Object.keys(local.entries).length

      // A mirror belonging to somebody else is discarded, never merged.
      if (local.userId && local.userId !== user.id) {
        resetLocal()
        setUserId(user.id)
        setReconcile('resolved')
        return
      }

      // Already reconciled with this account on this device. A token refresh
      // hands us a new `user` object identity and re-runs this effect, so
      // without this guard the dialog would reappear roughly hourly.
      if (local.userId === user.id) {
        setReconcile('resolved')
        return
      }

      const { count, error } = await supabase
        .from('library_entries')
        .select('media_id', { count: 'exact', head: true })
        .is('deleted_at', null)
      if (cancelled) return
      if (error) {
        // We cannot tell whether the account has entries; merging is the safe
        // default because the merge is last-write-wins and loses nothing, so
        // resolve and let the engine run rather than getting stuck forever.
        setReconcile('resolved')
        return
      }

      if (localCount > 0 && count > 0) {
        setReconcile({ needed: true, localCount, accountCount: count })
      } else {
        setUserId(user.id)
        setReconcile('resolved')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user, resetLocal, setUserId])

  // One sync engine per signed-in user. Torn down (and its listeners removed)
  // the moment there is no user (or the reconcile decision isn't 'resolved'
  // yet), so a guest — or an undecided/mid-dialog sign-in — never has a live
  // engine around.
  useEffect(() => {
    if (!user || reconcile !== 'resolved') {
      engineRef.current?.stop()
      engineRef.current = null
      setSyncState('idle')
      return
    }

    const engine = createEngine({
      userId: user.id,
      getLibrary: () => stateRef.current,
      getOutbox: () => outbox,
      applyRemoteRows,
      setCursor,
      onState: (state, extra) => {
        setSyncState(state)
        if (state === 'idle' && extra?.at) setLastSyncedAt(extra.at)
        if (extra?.dropped?.length) {
          sonner.error(
            `${extra.dropped.length} change${extra.dropped.length === 1 ? '' : 's'} couldn't be saved to your account.`,
          )
        }
      },
    })
    engineRef.current = engine
    engine.start()
    return () => engine.stop()
  }, [user, outbox, applyRemoteRows, setCursor, reconcile])

  // Every local mutation nudges the debounced push.
  useEffect(() => {
    if (pendingCount > 0) engineRef.current?.schedulePush()
  }, [pendingCount])

  const syncNow = useCallback(() => engineRef.current?.syncNow(), [])

  const replaceAll = useCallback((library) => dispatch({ type: 'REPLACE_ALL', library }), [])

  // Derived: array form + quick membership lookup.
  const entries = useMemo(() => Object.values(state.entries), [state.entries])
  const hasEntry = useCallback((id) => Boolean(state.entries[id]), [state.entries])
  const getEntry = useCallback((id) => state.entries[id] || null, [state.entries])

  const value = useMemo(
    () => ({
      entries,
      count: entries.length,
      hasEntry,
      getEntry,
      addEntry,
      removeEntry,
      clearShelf,
      updateProgress,
      setStatus,
      setScore,
      setNotes,
      exportLibrary: doExport,
      importLibrary: doImport,
      library: state,
      outbox,
      pendingCount,
      applyRemoteRows,
      setCursor,
      setUserId,
      resetLocal,
      resetDevice,
      replaceAll,
      syncState,
      lastSyncedAt,
      syncNow,
      reconcile,
      resolveReconcile,
    }),
    [
      entries,
      hasEntry,
      getEntry,
      addEntry,
      removeEntry,
      clearShelf,
      updateProgress,
      setStatus,
      setScore,
      setNotes,
      doExport,
      doImport,
      state,
      outbox,
      pendingCount,
      applyRemoteRows,
      setCursor,
      setUserId,
      resetLocal,
      resetDevice,
      replaceAll,
      syncState,
      lastSyncedAt,
      syncNow,
      reconcile,
      resolveReconcile,
    ],
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const ctx = useContext(LibraryContext)
  if (!ctx) throw new Error('useLibrary must be used within a LibraryProvider')
  return ctx
}
