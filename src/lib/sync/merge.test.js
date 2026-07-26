import { describe, it, expect } from 'vitest'
import { mergeEntry, mergeLibrary, remoteFromRow } from './merge.js'

const T1 = 1000
const T2 = 2000
const T3 = 3000

const entry = (updatedAt, extra = {}) => ({
  id: 1,
  type: 'MANGA',
  title: 'Berserk',
  status: 'CURRENT',
  progress: 10,
  score: 0,
  notes: '',
  genres: [],
  addedAt: T1,
  updatedAt,
  ...extra,
})

const liveRemote = (updatedAt, extra = {}) => ({
  updatedAt,
  deletedAt: null,
  entry: entry(updatedAt, extra),
})

const deadRemote = (updatedAt) => ({ updatedAt, deletedAt: updatedAt, entry: null })

describe('mergeEntry — live remote', () => {
  it('takes the remote when there is no local entry', () => {
    const r = mergeEntry({}, liveRemote(T2))
    expect(r.entry.updatedAt).toBe(T2)
    expect(r.needsPush).toBe(false)
    expect(r.tombstone).toBeNull()
  })

  it('takes the remote when it is newer', () => {
    const r = mergeEntry({ local: entry(T1) }, liveRemote(T2, { progress: 99 }))
    expect(r.entry.progress).toBe(99)
    expect(r.needsPush).toBe(false)
  })

  it('keeps the local entry when it is newer, and flags it for push', () => {
    const r = mergeEntry({ local: entry(T2, { progress: 55 }) }, liveRemote(T1))
    expect(r.entry.progress).toBe(55)
    expect(r.needsPush).toBe(true)
  })

  it('keeps local on an exact tie without pushing', () => {
    const r = mergeEntry({ local: entry(T2, { progress: 7 }) }, liveRemote(T2, { progress: 8 }))
    expect(r.entry.progress).toBe(7)
    expect(r.needsPush).toBe(false)
  })

  it('resurrects an entry when the remote is newer than a local tombstone', () => {
    const r = mergeEntry({ localTombstoneAt: T1 }, liveRemote(T2))
    expect(r.entry.updatedAt).toBe(T2)
    expect(r.tombstone).toBeNull()
    expect(r.needsPush).toBe(false)
  })

  it('keeps a local tombstone that is newer than the remote, and pushes the delete', () => {
    const r = mergeEntry({ localTombstoneAt: T3 }, liveRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T3)
    expect(r.needsPush).toBe(true)
  })

  it('keeps a local tombstone on an exact tie and pushes the delete', () => {
    const r = mergeEntry({ localTombstoneAt: T2 }, liveRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T2)
    expect(r.needsPush).toBe(true)
  })
})

describe('mergeEntry — tombstone remote', () => {
  it('deletes locally when the tombstone is newer', () => {
    const r = mergeEntry({ local: entry(T1) }, deadRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T2)
    expect(r.needsPush).toBe(false)
  })

  it('deletes locally when there was no local entry at all', () => {
    const r = mergeEntry({}, deadRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T2)
    expect(r.needsPush).toBe(false)
  })

  it('deletes on a tie — a tombstone wins equal clocks', () => {
    const r = mergeEntry({ local: entry(T2) }, deadRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T2)
  })

  it('keeps a strictly newer local entry and pushes it — it was re-added', () => {
    const r = mergeEntry({ local: entry(T3, { progress: 4 }) }, deadRemote(T2))
    expect(r.entry.progress).toBe(4)
    expect(r.tombstone).toBeNull()
    expect(r.needsPush).toBe(true)
  })

  it('keeps the newer local tombstone when both sides are tombstones', () => {
    const r = mergeEntry({ localTombstoneAt: T3 }, deadRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T3)
    expect(r.needsPush).toBe(true)
  })
})

describe('mergeEntry — no remote', () => {
  it('keeps local untouched and does not push', () => {
    const r = mergeEntry({ local: entry(T1) }, null)
    expect(r.entry.updatedAt).toBe(T1)
    expect(r.needsPush).toBe(false)
  })
})

describe('mergeEntry is idempotent', () => {
  it('applying the same remote twice changes nothing', () => {
    const first = mergeEntry({ local: entry(T1) }, liveRemote(T2))
    const second = mergeEntry({ local: first.entry }, liveRemote(T2))
    expect(second.entry).toEqual(first.entry)
    expect(second.needsPush).toBe(false)
  })
})

describe('remoteFromRow', () => {
  it('reads a live row', () => {
    const r = remoteFromRow({
      media_id: '1',
      type: 'MANGA',
      title: 'Berserk',
      status: 'CURRENT',
      progress: 10,
      score: 0,
      notes: '',
      genres: [],
      added_at: '1970-01-01T00:00:01.000Z',
      updated_at: '1970-01-01T00:00:02.000Z',
      deleted_at: null,
    })
    expect(r.deletedAt).toBeNull()
    expect(r.updatedAt).toBe(2000)
    expect(r.entry.id).toBe(1)
  })

  it('reads a tombstone row without building an entry', () => {
    const r = remoteFromRow({
      media_id: '1',
      updated_at: '1970-01-01T00:00:02.000Z',
      deleted_at: '1970-01-01T00:00:02.000Z',
    })
    expect(r.entry).toBeNull()
    expect(r.deletedAt).toBe(2000)
  })
})

describe('mergeLibrary', () => {
  const row = (id, updatedAt, deleted = false) => ({
    media_id: String(id),
    type: 'MANGA',
    title: 'T' + id,
    status: 'CURRENT',
    progress: 1,
    score: 0,
    notes: '',
    genres: [],
    added_at: new Date(T1).toISOString(),
    updated_at: new Date(updatedAt).toISOString(),
    deleted_at: deleted ? new Date(updatedAt).toISOString() : null,
  })

  it('applies every row and collects the ids that still need pushing', () => {
    const local = {
      entries: { 1: entry(T3, { id: 1, progress: 42 }), 2: entry(T1, { id: 2 }) },
      tombstones: {},
    }
    const out = mergeLibrary(local, [row(1, T2), row(2, T3), row(3, T2)])

    expect(out.entries[1].progress).toBe(42) // local newer, survived
    expect(out.entries[2].updatedAt).toBe(T3) // remote newer, replaced
    expect(out.entries[3]).toBeDefined() // new from remote
    expect(out.pushIds).toEqual(['1'])
  })

  it('removes an entry when a tombstone row arrives', () => {
    const local = { entries: { 1: entry(T1, { id: 1 }) }, tombstones: {} }
    const out = mergeLibrary(local, [row(1, T2, true)])
    expect(out.entries[1]).toBeUndefined()
    expect(out.tombstones[1]).toBe(T2)
    expect(out.pushIds).toEqual([])
  })

  it('leaves untouched local entries alone', () => {
    const local = { entries: { 9: entry(T1, { id: 9 }) }, tombstones: {} }
    const out = mergeLibrary(local, [])
    expect(out.entries[9].updatedAt).toBe(T1)
    expect(out.pushIds).toEqual([])
  })
})

describe('clearing the shelf', () => {
  const row = (id, updatedAt, deleted = false) => ({
    media_id: String(id),
    type: 'MANGA',
    title: 'T' + id,
    status: 'CURRENT',
    progress: 1,
    score: 0,
    notes: '',
    genres: [],
    added_at: new Date(T1).toISOString(),
    updated_at: new Date(updatedAt).toISOString(),
    deleted_at: deleted ? new Date(updatedAt).toISOString() : null,
  })

  // Mirrors the CLEAR_SHELF reducer case: every entry becomes a tombstone,
  // stamped later than anything the server could still be holding.
  const clear = (state) => {
    const tombstones = { ...state.tombstones }
    for (const id of Object.keys(state.entries)) tombstones[id] = T3
    return { ...state, entries: {}, tombstones }
  }

  it('tombstones every entry and leaves none behind', () => {
    const cleared = clear({
      entries: { 1: entry(T1, { id: 1 }), 2: entry(T1, { id: 2 }) },
      tombstones: {},
    })
    expect(cleared.entries).toEqual({})
    expect(Object.keys(cleared.tombstones).sort()).toEqual(['1', '2'])
  })

  it('keeps an older server row from resurrecting a cleared entry', () => {
    const cleared = clear({ entries: { 1: entry(T1, { id: 1 }) }, tombstones: {} })
    const { entries } = mergeLibrary(cleared, [row(1, T2)])
    expect(entries['1']).toBeUndefined()
  })

  it('still pushes the deletion so the server learns about it', () => {
    const cleared = clear({ entries: { 1: entry(T1, { id: 1 }) }, tombstones: {} })
    const { pushIds } = mergeLibrary(cleared, [row(1, T2)])
    expect(pushIds).toContain('1')
  })
})
