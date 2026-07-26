// ---------------------------------------------------------------------------
// The ONE place `shelf.prefs.v1` is read from / written to. Preferences are
// device-local on purpose: they never enter the synced library blob, so the
// merge logic in sync/merge.js has no opinion about them.
// ---------------------------------------------------------------------------

export const PREFS_KEY = 'shelf.prefs.v1'
export const LEGACY_THEME_KEY = 'shelf.theme'
const CURRENT_VERSION = 1

// Allowed values per key. A stored value outside this set is treated as
// corruption and replaced by the default, so a hand-edited blob can never put
// an unrenderable state into the UI.
const ENUMS = {
  theme: ['light', 'dark', 'system'],
  reduceMotion: ['system', 'always'],
  density: ['comfortable', 'compact'],
  defaultView: ['grid', 'list'],
  defaultSort: ['updated', 'added', 'score', 'title'],
}

const BOOLEANS = ['coverTilt', 'rememberFilters', 'completeOnLastUnit', 'allowAdult']

export function defaultPrefs() {
  return {
    version: CURRENT_VERSION,
    theme: 'system',
    reduceMotion: 'system',
    coverTilt: true,
    density: 'comfortable',
    defaultView: 'grid',
    rememberFilters: true,
    defaultSort: 'updated',
    lastFilters: null,
    completeOnLastUnit: true,
    allowAdult: false,
  }
}

/**
 * Load preferences. Never throws: anything unreadable yields defaults so the
 * app always boots. Unknown keys are dropped and missing keys are filled, so
 * the returned object always has every field.
 */
export function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return migrateLegacyTheme()
    return normalize(JSON.parse(raw))
  } catch (err) {
    console.error('[prefs] failed to load, using defaults:', err)
    return defaultPrefs()
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(normalize(prefs)))
    return true
  } catch (err) {
    console.error('[prefs] failed to save:', err)
    return false
  }
}

// Build a complete, valid object from an arbitrary input: start from defaults,
// accept only known keys carrying an allowed value.
function normalize(input) {
  const base = defaultPrefs()
  if (!input || typeof input !== 'object') return base

  for (const key of Object.keys(ENUMS)) {
    if (ENUMS[key].includes(input[key])) base[key] = input[key]
  }
  for (const key of BOOLEANS) {
    if (typeof input[key] === 'boolean') base[key] = input[key]
  }
  if (input.lastFilters && typeof input.lastFilters === 'object') {
    base.lastFilters = input.lastFilters
  }
  return base
}

// The pre-v1 app stored the theme as a bare string under `shelf.theme`. Carry
// it over once, then drop the old key so it is never consulted again.
function migrateLegacyTheme() {
  const prefs = defaultPrefs()
  try {
    const legacy = localStorage.getItem(LEGACY_THEME_KEY)
    if (legacy === 'light' || legacy === 'dark') {
      prefs.theme = legacy
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
      localStorage.removeItem(LEGACY_THEME_KEY)
    }
  } catch {
    /* a failed migration must not stop the app from booting */
  }
  return prefs
}
