// ---------------------------------------------------------------------------
// Entry ⇄ database row. The app speaks camelCase with millisecond timestamps;
// Postgres speaks snake_case with timestamptz. This module is the only place
// that knows both.
// ---------------------------------------------------------------------------

/**
 * `media_id` is a text column because Jikan ids look like "mal-85143" while
 * AniList ids are numeric (see src/lib/jikan.js). Coming back out, a numeric id
 * must become a Number again: src/components/randomizer/pick.js compares ids
 * with `!==`, so a stray string would silently break the anti-repeat guard.
 */
export function normalizeMediaId(value) {
  if (typeof value === 'number') return value
  return /^\d+$/.test(value) ? Number(value) : value
}

export function entryToRow(entry, userId) {
  return {
    user_id: userId,
    media_id: String(entry.id),
    source: entry.source ?? 'anilist',
    mal_id: entry.malId ?? null,
    type: entry.type,
    title: entry.title,
    cover_image: entry.coverImage ?? null,
    banner_image: entry.bannerImage ?? null,
    color: entry.color ?? null,
    total_units: entry.totalUnits ?? null,
    format: entry.format ?? null,
    release_status: entry.releaseStatus ?? null,
    genres: entry.genres ?? [],
    average_score: entry.averageScore ?? null,
    year: entry.year ?? null,
    status: entry.status,
    progress: entry.progress ?? 0,
    score: entry.score ?? 0,
    notes: entry.notes ?? '',
    added_at: new Date(entry.addedAt).toISOString(),
    updated_at: new Date(entry.updatedAt).toISOString(),
    deleted_at: null,
  }
}

export function rowToEntry(row) {
  return {
    id: normalizeMediaId(row.media_id),
    source: row.source,
    malId: row.mal_id,
    type: row.type,
    title: row.title,
    coverImage: row.cover_image,
    bannerImage: row.banner_image,
    color: row.color,
    totalUnits: row.total_units,
    format: row.format,
    releaseStatus: row.release_status,
    genres: row.genres ?? [],
    averageScore: row.average_score,
    year: row.year,
    status: row.status,
    progress: row.progress,
    score: row.score,
    notes: row.notes ?? '',
    addedAt: Date.parse(row.added_at),
    updatedAt: Date.parse(row.updated_at),
  }
}

/**
 * A deletion travels as an UPDATE, not an upsert: a local tombstone stores only
 * a timestamp, so the `not null` columns (title, type, status…) are gone and
 * there is nothing to insert with. If the row never reached the server, the
 * update matches zero rows — which is correct, there is nothing to bury.
 */
export function tombstoneToRow(mediaId, deletedAtMs, userId) {
  const iso = new Date(deletedAtMs).toISOString()
  return { user_id: userId, media_id: String(mediaId), deleted_at: iso, updated_at: iso }
}
