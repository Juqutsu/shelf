import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from 'react'
import { loadLibrary, saveLibrary, exportLibrary, importLibraryFile } from '../lib/storage.js'
import { deriveType, bestTitle } from '../lib/types.js'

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
      return { ...state, entries: next }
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
  // Lazy init: hydrate from localStorage exactly once on mount.
  const [state, dispatch] = useReducer(reducer, null, loadLibrary)

  // Persist on every change. storage.saveLibrary swallows its own errors.
  useEffect(() => {
    saveLibrary(state)
  }, [state])

  // ---- Actions (stable identities) ----
  const addEntry = useCallback((media, status) => dispatch({ type: 'ADD', media, status }), [])
  const removeEntry = useCallback((id) => dispatch({ type: 'REMOVE', id }), [])
  const updateProgress = useCallback(
    (id, progress) => dispatch({ type: 'SET_PROGRESS', id, progress }),
    [],
  )
  const setStatus = useCallback((id, status) => dispatch({ type: 'SET_STATUS', id, status }), [])
  const setScore = useCallback((id, score) => dispatch({ type: 'SET_SCORE', id, score }), [])
  const setNotes = useCallback((id, notes) => dispatch({ type: 'SET_NOTES', id, notes }), [])

  const doExport = useCallback(() => exportLibrary(state), [state])
  const doImport = useCallback(async (file) => {
    const library = await importLibraryFile(file)
    dispatch({ type: 'REPLACE_ALL', library })
    return Object.keys(library.entries).length
  }, [])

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
    }),
    [entries, hasEntry, getEntry, addEntry, removeEntry, updateProgress, setStatus, setScore, setNotes, doExport, doImport],
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const ctx = useContext(LibraryContext)
  if (!ctx) throw new Error('useLibrary must be used within a LibraryProvider')
  return ctx
}
