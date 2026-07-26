import { rowToEntry } from './mapping.js'

// ---------------------------------------------------------------------------
// Reconciliation. Pure, synchronous, no I/O.
//
// The rule is last-write-wins per entry on the *client* clock (`updatedAt`),
// with deletions represented as tombstones so that a delete on one device is
// not undone by a stale copy on another.
//
// Progress is deliberately NOT merged with max(). Taking the higher chapter
// count looks smarter but silently defeats a correction downward, which people
// make often after a mis-tapped +1. Predictable beats occasionally-clever.
// ---------------------------------------------------------------------------

/** Convert a pulled DB row into the shape mergeEntry expects. */
export function remoteFromRow(row) {
  const deletedAt = row.deleted_at ? Date.parse(row.deleted_at) : null
  return {
    updatedAt: Date.parse(row.updated_at),
    deletedAt,
    entry: deletedAt ? null : rowToEntry(row),
  }
}

/**
 * Reconcile one entry.
 *
 * @param local  { local?: Entry, localTombstoneAt?: number } — the local side
 * @param remote { updatedAt, deletedAt, entry } | null
 * @returns { entry: Entry|null, tombstone: number|null, needsPush: boolean }
 *
 * `needsPush` is load-bearing. Whenever the local side wins, the server still
 * holds the older row; if that id is not re-enqueued the two devices disagree
 * forever and nothing ever repairs it.
 */
export function mergeEntry({ local, localTombstoneAt }, remote) {
  if (!remote) {
    return {
      entry: local ?? null,
      tombstone: local ? null : (localTombstoneAt ?? null),
      needsPush: false,
    }
  }

  // The local clock is the entry's own updatedAt, or the tombstone's timestamp
  // when the entry has been deleted here.
  const localClock = local ? local.updatedAt : (localTombstoneAt ?? -Infinity)

  if (remote.deletedAt != null) {
    // A tombstone wins ties: if both sides changed at the same instant, staying
    // deleted is the safer of the two, because the entry can always be re-added.
    if (remote.updatedAt >= localClock) {
      return { entry: null, tombstone: remote.deletedAt, needsPush: false }
    }
    // Local is strictly newer — the entry was re-added or edited after the
    // delete, so it survives and the server has to be told.
    if (local) return { entry: local, tombstone: null, needsPush: true }
    return { entry: null, tombstone: localTombstoneAt, needsPush: true }
  }

  if (remote.updatedAt > localClock) {
    return { entry: remote.entry, tombstone: null, needsPush: false }
  }

  if (remote.updatedAt < localClock) {
    if (local) return { entry: local, tombstone: null, needsPush: true }
    // A local tombstone outranks a live remote row: push the deletion.
    return { entry: null, tombstone: localTombstoneAt, needsPush: true }
  }

  // Exact tie. A tombstone still wins — symmetrically with the remote-tombstone
  // case above. Without this, a local delete racing a remote edit at the same
  // millisecond is silently undone, and which side wins depends on which device
  // pulled first. needsPush, because the server still holds the live row.
  if (!local && localTombstoneAt != null) {
    return { entry: null, tombstone: localTombstoneAt, needsPush: true }
  }

  // Otherwise keep what is here: the two versions are the same age anyway.
  return { entry: local ?? remote.entry, tombstone: null, needsPush: false }
}

/**
 * Apply a page of pulled rows to the local library.
 * Returns fresh objects — never mutates the input.
 */
export function mergeLibrary({ entries, tombstones }, rows) {
  const nextEntries = { ...entries }
  const nextTombstones = { ...tombstones }
  const pushIds = []

  for (const row of rows) {
    const id = String(row.media_id)
    const result = mergeEntry(
      { local: nextEntries[id], localTombstoneAt: nextTombstones[id] },
      remoteFromRow(row),
    )

    if (result.entry) {
      nextEntries[id] = result.entry
      delete nextTombstones[id]
    } else {
      delete nextEntries[id]
      if (result.tombstone != null) nextTombstones[id] = result.tombstone
    }

    if (result.needsPush) pushIds.push(id)
  }

  return { entries: nextEntries, tombstones: nextTombstones, pushIds }
}
