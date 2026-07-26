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
