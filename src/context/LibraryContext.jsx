import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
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

function reducer(state, action) {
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
      return { ...state, entries: { ...state.entries, [id]: entry } }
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

    case 'SET_PROGRESS': {
      const entry = state.entries[action.id]
      if (!entry) return state
      const progress = clampProgress(action.progress, entry.totalUnits)

      // Auto-status: reaching the total marks it Completed; nudging a Completed
      // item back below its total returns it to Reading/Watching.
      let status = entry.status
      if (entry.totalUnits && progress >= entry.totalUnits) status = 'COMPLETED'
      else if (entry.status === 'COMPLETED' && progress < entry.totalUnits) status = 'CURRENT'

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
  const [syncState, setSyncState] = useState('idle')
  const [lastSyncedAt, setLastSyncedAt] = useState(null)
  const engineRef = useRef(null)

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
    },
    [enqueue],
  )
  const removeEntry = useCallback(
    (id) => {
      dispatch({ type: 'REMOVE', id })
      enqueue(id)
    },
    [enqueue],
  )
  const updateProgress = useCallback(
    (id, progress) => {
      dispatch({ type: 'SET_PROGRESS', id, progress })
      enqueue(id)
    },
    [enqueue],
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

  // One sync engine per signed-in user. Torn down (and its listeners removed)
  // the moment there is no user, so a guest never has a live engine around.
  useEffect(() => {
    if (!user) {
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
      },
    })
    engineRef.current = engine
    engine.start()
    return () => engine.stop()
  }, [user, outbox, applyRemoteRows, setCursor])

  // Every local mutation nudges the debounced push.
  useEffect(() => {
    if (pendingCount > 0) engineRef.current?.schedulePush()
  }, [pendingCount])

  const syncNow = useCallback(() => engineRef.current?.syncNow(), [])

  /** Explicit sign-out only. Never call this for an expired session. */
  const resetLocal = useCallback(() => {
    outbox.clear()
    clearAllLocal()
    dispatch({ type: 'RESET_LOCAL' })
  }, [outbox])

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
      replaceAll,
      syncState,
      lastSyncedAt,
      syncNow,
    }),
    [
      entries,
      hasEntry,
      getEntry,
      addEntry,
      removeEntry,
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
      replaceAll,
      syncState,
      lastSyncedAt,
      syncNow,
    ],
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const ctx = useContext(LibraryContext)
  if (!ctx) throw new Error('useLibrary must be used within a LibraryProvider')
  return ctx
}
