import { describe, it, expect, vi } from 'vitest'
import { createOutbox, splitBatches, groupTombstones } from './outbox.js'

describe('createOutbox', () => {
  it('coalesces repeated enqueues of the same id', () => {
    const box = createOutbox()
    box.add(1)
    box.add(1)
    box.add('1')
    expect(box.size()).toBe(1)
    expect(box.all()).toEqual(['1'])
  })

  it('stores ids as strings so numbers and strings cannot diverge', () => {
    const box = createOutbox({ initial: [7] })
    box.add('7')
    expect(box.all()).toEqual(['7'])
  })

  it('drains exactly the snapshotted ids and keeps ones added mid-flight', () => {
    const box = createOutbox({ initial: ['a', 'b'] })
    const snapshot = box.snapshot()
    box.add('c') // enqueued while the request is in flight
    box.drain(snapshot)
    expect(box.all()).toEqual(['c'])
  })

  it('re-adding an id during a flush keeps it queued after the drain', () => {
    const box = createOutbox({ initial: ['a'] })
    const snapshot = box.snapshot()
    box.drain(snapshot)
    box.add('a')
    expect(box.all()).toEqual(['a'])
  })

  it('notifies on every change', () => {
    const onChange = vi.fn()
    const box = createOutbox({ onChange })
    box.add('x')
    box.drain(['x'])
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('clear empties the queue', () => {
    const box = createOutbox({ initial: ['a', 'b'] })
    box.clear()
    expect(box.size()).toBe(0)
  })
})

describe('splitBatches', () => {
  const entries = { 1: { id: 1 }, 2: { id: 2 } }
  const tombstones = { 3: 1700000000000 }

  it('routes live ids to upsert and dead ids to the tombstone batch', () => {
    const out = splitBatches(['1', '2', '3'], entries, tombstones)
    expect(out.upsertIds).toEqual(['1', '2'])
    expect(out.tombstoneIds).toEqual(['3'])
    expect(out.orphanIds).toEqual([])
  })

  it('reports ids that are neither, so they can be dropped instead of retried forever', () => {
    const out = splitBatches(['9'], entries, tombstones)
    expect(out.upsertIds).toEqual([])
    expect(out.tombstoneIds).toEqual([])
    expect(out.orphanIds).toEqual(['9'])
  })
})

describe('groupTombstones', () => {
  it('puts a whole cleared shelf into one batch, because it shares one timestamp', () => {
    const stamp = 1700000000000
    const tombstones = { a: stamp, b: stamp, c: stamp }
    expect(groupTombstones(['a', 'b', 'c'], tombstones)).toEqual([
      { deletedAt: stamp, ids: ['a', 'b', 'c'] },
    ])
  })

  it('keeps ids deleted at different times apart, so no row gets the wrong timestamp', () => {
    const tombstones = { a: 1000, b: 2000, c: 1000 }
    expect(groupTombstones(['a', 'b', 'c'], tombstones)).toEqual([
      { deletedAt: 1000, ids: ['a', 'c'] },
      { deletedAt: 2000, ids: ['b'] },
    ])
  })

  it('caps a batch at the chunk size so one request never carries an unbounded list', () => {
    const tombstones = { a: 1, b: 1, c: 1, d: 1, e: 1 }
    expect(groupTombstones(['a', 'b', 'c', 'd', 'e'], tombstones, 2)).toEqual([
      { deletedAt: 1, ids: ['a', 'b'] },
      { deletedAt: 1, ids: ['c', 'd'] },
      { deletedAt: 1, ids: ['e'] },
    ])
  })

  it('loses no id: every input with a tombstone comes back out exactly once', () => {
    const tombstones = {}
    const ids = []
    for (let i = 0; i < 300; i += 1) {
      ids.push(String(i))
      tombstones[i] = i < 150 ? 1000 : 2000
    }
    const batches = groupTombstones(ids, tombstones, 200)
    expect(batches.flatMap((b) => b.ids).sort()).toEqual([...ids].sort())
    expect(batches.every((b) => b.ids.every((id) => tombstones[id] === b.deletedAt))).toBe(true)
  })

  it('skips ids with no tombstone rather than inventing a deletion for them', () => {
    expect(groupTombstones(['a', 'ghost'], { a: 1000 })).toEqual([{ deletedAt: 1000, ids: ['a'] }])
  })

  it('never emits an empty batch, even for an absurd chunk size', () => {
    const batches = groupTombstones(['a', 'b'], { a: 1, b: 1 }, 0)
    expect(batches).toEqual([
      { deletedAt: 1, ids: ['a'] },
      { deletedAt: 1, ids: ['b'] },
    ])
  })
})
