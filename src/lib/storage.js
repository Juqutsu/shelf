// ---------------------------------------------------------------------------
// The ONE place localStorage is read from / written to. The whole library is a
// single JSON object under one key. Keeping all (de)serialization here means the
// rest of the app never touches localStorage directly.
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'shelf.library.v1'
const CURRENT_VERSION = 1

// Shape of a fresh, empty library.
export function emptyLibrary() {
  return { version: CURRENT_VERSION, entries: {} }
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

// Forward-compatible migration hook. For now v1 is the only version; unknown
// shapes are normalized into a valid library.
function migrate(data) {
  if (!data || typeof data !== 'object' || typeof data.entries !== 'object') {
    return emptyLibrary()
  }
  return { version: CURRENT_VERSION, entries: data.entries || {} }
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
        resolve(migrate(data))
      } catch (err) {
        reject(new Error('Could not read backup: ' + err.message))
      }
    }
    reader.onerror = () => reject(new Error('Could not read the selected file.'))
    reader.readAsText(file)
  })
}
