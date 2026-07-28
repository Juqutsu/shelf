// ---------------------------------------------------------------------------
// Browse's filter vocabularies. Static on purpose: AniList exposes a
// GenreCollection query, but the set changes about once a year and a request
// per page load is a poor trade for that.
// ---------------------------------------------------------------------------

export const GENRES = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror',
  'Mahou Shoujo', 'Mecha', 'Music', 'Mystery', 'Psychological', 'Romance',
  'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller',
]

export const FORMATS = {
  anime: ['TV', 'TV_SHORT', 'MOVIE', 'SPECIAL', 'OVA', 'ONA', 'MUSIC'],
  manga: ['MANGA', 'NOVEL', 'ONE_SHOT'],
}

export const STATUSES = ['RELEASING', 'FINISHED', 'NOT_YET_RELEASED', 'CANCELLED', 'HIATUS']

/** Enum values are SCREAMING_SNAKE on the wire and Title Case on the page. */
export const humanise = (value) =>
  value
    .split('_')
    .map((word) => word[0] + word.slice(1).toLowerCase())
    .join(' ')

const THIS_YEAR = new Date().getFullYear()
// +1 so next season's titles are reachable; 1970 is AniList's own floor.
export const YEARS = Array.from({ length: THIS_YEAR + 1 - 1970 + 1 }, (_, i) =>
  String(THIS_YEAR + 1 - i)
)
