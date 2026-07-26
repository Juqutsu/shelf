import { describe, it, expect } from 'vitest'
import { reducer } from './LibraryContext.jsx'

const entry = (id) => ({
  id: String(id),
  type: 'MANGA',
  title: 'T' + id,
  status: 'CURRENT',
  progress: 1,
  score: 0,
  notes: '',
  genres: [],
  addedAt: 1000,
  updatedAt: 1000,
})

const shelf = (...ids) => ({
  version: 2,
  entries: Object.fromEntries(ids.map((id) => [String(id), entry(id)])),
  tombstones: {},
  cursor: null,
  userId: null,
})

describe('CLEAR_SHELF', () => {
  it('removes every entry', () => {
    const next = reducer(shelf(1, 2, 3), { type: 'CLEAR_SHELF' })
    expect(next.entries).toEqual({})
  })

  it('writes a tombstone for every entry it removed', () => {
    const next = reducer(shelf(1, 2, 3), { type: 'CLEAR_SHELF' })
    expect(Object.keys(next.tombstones).sort()).toEqual(['1', '2', '3'])
    for (const stamp of Object.values(next.tombstones)) {
      expect(typeof stamp).toBe('number')
      expect(stamp).toBeGreaterThan(0)
    }
  })

  it('keeps tombstones that were already there', () => {
    const state = { ...shelf(1), tombstones: { 99: 500 } }
    const next = reducer(state, { type: 'CLEAR_SHELF' })
    expect(next.tombstones['99']).toBe(500)
    expect(next.tombstones['1']).toBeGreaterThan(0)
  })

  it('leaves cursor and userId alone — clearing is not signing out', () => {
    const state = { ...shelf(1), cursor: '2026-07-26T10:00:00Z', userId: 'abc' }
    const next = reducer(state, { type: 'CLEAR_SHELF' })
    expect(next.cursor).toBe('2026-07-26T10:00:00Z')
    expect(next.userId).toBe('abc')
  })

  it('is a no-op on an already empty shelf', () => {
    const next = reducer(shelf(), { type: 'CLEAR_SHELF' })
    expect(next.entries).toEqual({})
    expect(next.tombstones).toEqual({})
  })
})
