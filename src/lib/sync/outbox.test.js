import { describe, it, expect, vi } from 'vitest'
import { createOutbox, splitBatches } from './outbox.js'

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
