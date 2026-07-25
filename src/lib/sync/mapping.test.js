import { describe, it, expect } from 'vitest'
import { normalizeMediaId, entryToRow, rowToEntry, tombstoneToRow } from './mapping.js'

const USER = '11111111-2222-3333-4444-555555555555'

const fullEntry = {
  id: 105398,
  source: 'anilist',
  malId: 85143,
  type: 'MANHWA',
  title: 'Solo Leveling',
  coverImage: 'https://img/cover.jpg',
  bannerImage: 'https://img/banner.jpg',
  color: '#1a3ac7',
  totalUnits: 201,
  format: 'MANGA',
  releaseStatus: 'FINISHED',
  genres: ['Action', 'Fantasy'],
  averageScore: 84,
  year: 2018,
  status: 'COMPLETED',
  progress: 201,
  score: 9,
  notes: 'peak',
  addedAt: 1700000000000,
  updatedAt: 1700000060000,
}

describe('normalizeMediaId', () => {
  it('turns an all-digit string back into a number', () => {
    expect(normalizeMediaId('105398')).toBe(105398)
  })
  it('leaves a prefixed Jikan id alone', () => {
    expect(normalizeMediaId('mal-85143')).toBe('mal-85143')
  })
  it('passes a number through', () => {
    expect(normalizeMediaId(42)).toBe(42)
  })
})

describe('entryToRow / rowToEntry', () => {
  it('round-trips a fully populated AniList entry', () => {
    expect(rowToEntry(entryToRow(fullEntry, USER))).toEqual(fullEntry)
  })

  it('round-trips a Jikan entry and keeps its string id', () => {
    const jikan = { ...fullEntry, id: 'mal-85143', source: 'jikan' }
    const back = rowToEntry(entryToRow(jikan, USER))
    expect(back.id).toBe('mal-85143')
    expect(back).toEqual(jikan)
  })

  it('round-trips an entry whose optional fields are all null', () => {
    const sparse = {
      ...fullEntry,
      malId: null,
      coverImage: null,
      bannerImage: null,
      color: null,
      totalUnits: null,
      format: null,
      releaseStatus: null,
      genres: [],
      averageScore: null,
      year: null,
      notes: '',
    }
    expect(rowToEntry(entryToRow(sparse, USER))).toEqual(sparse)
  })

  it('writes media_id as text and timestamps as ISO strings', () => {
    const row = entryToRow(fullEntry, USER)
    expect(row.media_id).toBe('105398')
    expect(row.user_id).toBe(USER)
    expect(row.added_at).toBe('2023-11-14T22:13:20.000Z')
    expect(row.deleted_at).toBeNull()
  })
})

describe('tombstoneToRow', () => {
  it('carries only the id and the two timestamps', () => {
    expect(tombstoneToRow(105398, 1700000000000, USER)).toEqual({
      user_id: USER,
      media_id: '105398',
      deleted_at: '2023-11-14T22:13:20.000Z',
      updated_at: '2023-11-14T22:13:20.000Z',
    })
  })
})
