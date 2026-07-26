// ---------------------------------------------------------------------------
// The ONE place localStorage is read from / written to. The whole library is a
// single JSON object under one key. Keeping all (de)serialization here means the
// rest of the app never touches localStorage directly.
// ---------------------------------------------------------------------------

export const STORAGE_KEY = 'shelf.library.v1'
export const OUTBOX_KEY = 'shelf.outbox.v1'
const CURRENT_VERSION = 2

// v2 adds three fields to the v1 shape:
//   tombstones — { [mediaId]: deletedAtMs }, so a delete made offline survives
//                until it has been pushed. Without them the next pull happily
//                resurrects anything deleted on another device.
//   cursor     — the highest server_updated_at seen, for incremental pulls.
//   userId     — whose mirror this is, so one account's shelf is never merged
//                into another's on a shared machine.
export function emptyLibrary() {
  return { version: CURRENT_VERSION, entries: {}, tombstones: {}, cursor: null, userId: null }
}

/**
 * Load and hydrate the library from localStorage. Never throws: a corrupt or
 * missing blob yields an empty library so the app always boots.
 */
export function loadLibrary() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyLibrary()
    const parsed = JSON.parse(raw)
    return migrate(parsed)
  } catch (err) {
    console.error('[storage] failed to load library, starting fresh:', err)
    return emptyLibrary()
  }
}

/**
 * Persist the library. Called on every mutation from the context. Swallows
 * quota/serialization errors after logging so a save failure never crashes the UI.
 */
export function saveLibrary(library) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library))
    return true
  } catch (err) {
    console.error('[storage] failed to save library:', err)
    return false
  }
}

// Migration is purely additive, so a v1 blob upgrades by gaining defaults.
// Anything unrecognisable becomes an empty library — the app must always boot.
function migrate(data) {
  if (!data || typeof data !== 'object' || typeof data.entries !== 'object' || data.entries === null) {
    return emptyLibrary()
  }
  return {
    version: CURRENT_VERSION,
    entries: data.entries || {},
    tombstones: data.tombstones || {},
    cursor: data.cursor ?? null,
    userId: data.userId ?? null,
  }
}

/** Ids with local changes that have not reached the server yet. */
export function loadOutbox() {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function saveOutbox(ids) {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify([...ids].map(String)))
    return true
  } catch (err) {
    console.error('[storage] failed to save outbox:', err)
    return false
  }
}

/** Explicit sign-out only. Never call this for an expired session. */
export function clearAllLocal() {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(OUTBOX_KEY)
}

// ---- Export / Import -------------------------------------------------------

/**
 * Trigger a download of the library as a timestamped .json backup file.
 */
export function exportLibrary(library) {
  const blob = new Blob([JSON.stringify(library, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `shelf-backup-${stamp}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/**
 * Parse an imported File into a validated library object.
 * Resolves with { library } or rejects with an Error describing the problem.
 */
export function importLibraryFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result)
        if (!data || typeof data.entries !== 'object' || data.entries === null) {
          throw new Error('File does not look like a Shelf backup (missing entries).')
        }
        const lib = migrate(data)
        // A backup is a set of entries, not a device identity. Carrying its
        // userId would make the next reconcile treat this as somebody else's
        // mirror and wipe it; carrying its cursor would skip rows on pull.
        resolve({ ...lib, userId: null, cursor: null })
      } catch (err) {
        reject(new Error('Could not read backup: ' + err.message))
      }
    }
    reader.onerror = () => reject(new Error('Could not read the selected file.'))
    reader.readAsText(file)
  })
}
