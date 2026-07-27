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

// The existing `shelf()` helper builds a CURRENT entry with no total, so these
// cases need to state their own status, progress and total.
const shelfWith = (fields) => ({
  version: 2,
  entries: { '1': { ...entry(1), ...fields } },
  tombstones: {},
  cursor: null,
  userId: null,
})

describe('SET_PROGRESS', () => {
  it('moves a planned title to CURRENT on its first unit', () => {
    const next = reducer(shelfWith({ status: 'PLANNING', progress: 0, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 1,
    })
    expect(next.entries['1'].status).toBe('CURRENT')
    expect(next.entries['1'].progress).toBe(1)
  })

  it('leaves the status alone when automation is switched off', () => {
    const next = reducer(shelfWith({ status: 'PLANNING', progress: 0, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 1,
      autoComplete: false,
    })
    expect(next.entries['1'].status).toBe('PLANNING')
    expect(next.entries['1'].progress).toBe(1)

    // A fixture where automation-on and automation-off genuinely diverge: at
    // 11/12 bumped to the total, automation on would complete it. This fails
    // if the `nextStatus` call is deleted or the guard is inverted.
    const stillCurrent = reducer(shelfWith({ status: 'CURRENT', progress: 11, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 12,
      autoComplete: false,
    })
    expect(stillCurrent.entries['1'].status).toBe('CURRENT')
  })

  it('completes a title that reaches its total', () => {
    const next = reducer(shelfWith({ status: 'CURRENT', progress: 11, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 12,
    })
    expect(next.entries['1'].status).toBe('COMPLETED')
  })

  it('clamps past the total first, so an overshoot still completes', () => {
    // An overshoot is clamped to the total and still completes. (This cannot
    // distinguish a clamped value from a raw one reaching nextStatus: both
    // rules are thresholds against the same total, so the two are
    // observationally equivalent. It pins the clamp, not the wiring.)
    const next = reducer(shelfWith({ status: 'CURRENT', progress: 5, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 99,
    })
    expect(next.entries['1'].progress).toBe(12)
    expect(next.entries['1'].status).toBe('COMPLETED')
  })

  it('returns a completed title to CURRENT when it is nudged back', () => {
    const next = reducer(shelfWith({ status: 'COMPLETED', progress: 12, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 11,
    })
    expect(next.entries['1'].status).toBe('CURRENT')
  })

  it('is a no-op for an id that is not on the shelf', () => {
    const before = shelfWith({ status: 'PLANNING', progress: 0, totalUnits: 12 })
    expect(reducer(before, { type: 'SET_PROGRESS', id: 'nope', progress: 3 })).toBe(before)
  })
})
