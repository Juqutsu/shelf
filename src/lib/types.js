// ---------------------------------------------------------------------------
// Shared vocabulary for the whole app: media types, library statuses, and the
// small pure functions that map AniList's raw fields onto our model.
// ---------------------------------------------------------------------------

// Our four content "types". AniList doesn't hand these to us directly — anime is
// its own `type`, but manga/manhwa/manhua all come back as type MANGA and are
// only distinguishable via `countryOfOrigin` (JP/KR/CN).
export const TYPES = {
  MANGA: { key: 'MANGA', label: 'Manga', badge: 'JP', unit: 'Ch' },
  MANHWA: { key: 'MANHWA', label: 'Manhwa', badge: 'KR', unit: 'Ch' },
  MANHUA: { key: 'MANHUA', label: 'Manhua', badge: 'CN', unit: 'Ch' },
  ANIME: { key: 'ANIME', label: 'Anime', badge: 'Anime', unit: 'Ep' },
}

export const TYPE_ORDER = ['MANGA', 'MANHWA', 'MANHUA', 'ANIME']

// Library statuses. We store AniList-style keys internally but relabel per media
// type in the UI ("Reading" for manga, "Watching" for anime, etc).
// Status colours are drawn from the actual Riso ink library (Fluorescent Pink,
// Federal Blue, Green, Orange, Grey) rather than a generic UI ramp — so the
// whole app can only ever print in colours a duplicator could really lay down.
// `dot` is the lifted variant used on the dark ("Ink") theme.
export const STATUSES = {
  CURRENT: { key: 'CURRENT', label: 'Reading', animeLabel: 'Watching', color: '#E6006A', dot: '#FF3E91' },
  PLANNING: { key: 'PLANNING', label: 'Plan to Read', animeLabel: 'Plan to Watch', color: '#1A3AC7', dot: '#6A82FF' },
  COMPLETED: { key: 'COMPLETED', label: 'Completed', animeLabel: 'Completed', color: '#00A95C', dot: '#2FD08A' },
  PAUSED: { key: 'PAUSED', label: 'On Hold', animeLabel: 'On Hold', color: '#FF6C2F', dot: '#FF8F5E' },
  DROPPED: { key: 'DROPPED', label: 'Dropped', animeLabel: 'Dropped', color: '#8C8279', dot: '#A79C90' },
}

export const STATUS_ORDER = ['CURRENT', 'PLANNING', 'COMPLETED', 'PAUSED', 'DROPPED']

/**
 * The CSS variable holding a status ink. Components use this instead of the raw
 * hex so the ink lifts automatically on the dark theme without any component
 * needing to know which theme is active (see the --st-* tokens in index.css).
 */
export function statusInk(statusKey) {
  return STATUSES[statusKey] ? `var(--st-${statusKey})` : 'currentColor'
}

// Sort options for the library view.
export const SORT_OPTIONS = [
  { key: 'updated', label: 'Last updated' },
  { key: 'added', label: 'Date added' },
  { key: 'score', label: 'My score' },
  { key: 'title', label: 'Title' },
]

/**
 * Derive one of our four types from an AniList media object.
 * Anime is unambiguous; everything else keys off countryOfOrigin.
 */
export function deriveType(media) {
  if (media?.type === 'ANIME') return 'ANIME'
  switch (media?.countryOfOrigin) {
    case 'KR':
      return 'MANHWA'
    case 'CN':
      return 'MANHUA'
    case 'JP':
    default:
      return 'MANGA' // JP + any unknown origin defaults to manga
  }
}

// Status label that respects whether the entry is watched vs read.
export function statusLabel(statusKey, typeKey) {
  const s = STATUSES[statusKey]
  if (!s) return statusKey
  return typeKey === 'ANIME' ? s.animeLabel : s.label
}

// "Reading" vs "Watching" as a verb, used on the primary tab + buttons.
export function progressVerb(typeKey) {
  return typeKey === 'ANIME' ? 'Watching' : 'Reading'
}

// Unit noun ("chapter" / "episode") for progress copy.
export function unitNoun(typeKey, plural = false) {
  const n = typeKey === 'ANIME' ? 'episode' : 'chapter'
  return plural ? n + 's' : n
}

// Prefer AniList's best available title. English when present, else romaji.
export function bestTitle(title) {
  if (!title) return 'Untitled'
  return title.english || title.romaji || title.native || 'Untitled'
}

// AniList sometimes returns null for coverImage.color; fall back to our accent.
export function coverColor(media) {
  return media?.coverImage?.color || '#8b5cf6'
}
