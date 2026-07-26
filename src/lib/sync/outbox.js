// ---------------------------------------------------------------------------
// The outbox holds MEDIA IDS, not mutations.
//
// Pressing +1 five times enqueues one id and pushes the final state once. That
// makes every push idempotent, so retrying after a dropped connection can never
// double-count — which is the failure a delta-based queue would have.
// ---------------------------------------------------------------------------

export function createOutbox({ initial = [], onChange = () => {} } = {}) {
  const ids = new Set(initial.map(String))
  const notify = () => onChange([...ids])

  return {
    add(id) {
      ids.add(String(id))
      notify()
    },
    addMany(list) {
      list.forEach((id) => ids.add(String(id)))
      notify()
    },
    size: () => ids.size,
    all: () => [...ids],
    /** Freeze the current set for a flush. */
    snapshot: () => [...ids],
    /**
     * Remove exactly the ids that were sent. Anything enqueued while the
     * request was in flight stays, and the next flush picks it up.
     */
    drain(sent) {
      sent.forEach((id) => ids.delete(String(id)))
      notify()
    },
    clear() {
      ids.clear()
      notify()
    },
  }
}

/**
 * Split a flush into its two batches. Live entries go up as an upsert; deleted
 * ones go up as an update, because a tombstone carries only a timestamp and the
 * row's `not null` columns no longer exist locally.
 *
 * `orphanIds` are ids that are in neither map — they can only come from a bug or
 * a hand-edited blob. They are reported so the engine can drop them rather than
 * retry them forever.
 */
export function splitBatches(ids, entries, tombstones) {
  const upsertIds = []
  const tombstoneIds = []
  const orphanIds = []

  for (const id of ids) {
    if (entries[id]) upsertIds.push(id)
    else if (tombstones[id] != null) tombstoneIds.push(id)
    else orphanIds.push(id)
  }

  return { upsertIds, tombstoneIds, orphanIds }
}

/**
 * Group tombstone ids into batches that can travel as a single UPDATE.
 *
 * Every id in a batch shares one deletion timestamp, so one statement setting
 * `deleted_at`/`updated_at` for the whole list is exactly equivalent to sending
 * the same values one row at a time. That is the common case rather than a
 * lucky one: clearing the shelf stamps every tombstone with a single timestamp,
 * and it was that path — one serial request per id — that made the id-at-a-time
 * loop unusable on a large shelf.
 *
 * Batches are capped at `chunkSize` so a single request never carries an
 * unbounded id list. Ordering is stable: timestamps come out in the order they
 * were first seen and ids keep their order inside a batch, which keeps a failed
 * flush replaying in the same shape it failed in.
 *
 * Ids with no tombstone are skipped — `splitBatches` is what decides an id is a
 * deletion, and this must not invent one for an id it disagrees about.
 */
export function groupTombstones(ids, tombstones, chunkSize = 200) {
  const size = Math.max(1, Math.floor(chunkSize) || 1)
  const byStamp = new Map()

  for (const id of ids) {
    const deletedAt = tombstones[id]
    if (deletedAt == null) continue
    const bucket = byStamp.get(deletedAt)
    if (bucket) bucket.push(id)
    else byStamp.set(deletedAt, [id])
  }

  const batches = []
  for (const [deletedAt, bucket] of byStamp) {
    for (let i = 0; i < bucket.length; i += size) {
      batches.push({ deletedAt, ids: bucket.slice(i, i + size) })
    }
  }
  return batches
}
