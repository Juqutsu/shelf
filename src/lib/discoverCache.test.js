import { describe, it, expect, beforeEach } from 'vitest'
import {
  DISCOVER_KEY,
  TTL,
  emptyCache,
  loadCache,
  saveCache,
  shelfHash,
  trendingUsable,
  seasonUsable,
  recoUsable,
  sequelsUsable,
} from './discoverCache.js'

const NOW = 1_800_000_000_000

beforeEach(() => localStorage.clear())

describe('loadCache', () => {
  it('returns an empty cache when nothing is stored', () => {
    expect(loadCache()).toEqual(emptyCache())
  })

  it('treats unparseable JSON as absent rather than throwing', () => {
    localStorage.setItem(DISCOVER_KEY, 'not json {{{')
    expect(loadCache()).toEqual(emptyCache())
  })

  it('treats a cache from another version as absent', () => {
    localStorage.setItem(DISCOVER_KEY, JSON.stringify({ version: 99, trending: { media: [1] } }))
    expect(loadCache()).toEqual(emptyCache())
  })

  it('repairs a dismissed list that is not an array', () => {
    localStorage.setItem(DISCOVER_KEY, JSON.stringify({ ...emptyCache(), dismissed: 'nope' }))
    expect(loadCache().dismissed).toEqual([])
  })

  it('round-trips through save', () => {
    const cache = { ...emptyCache(), dismissed: ['1', '2'] }
    expect(saveCache(cache)).toBe(true)
    expect(loadCache()).toEqual(cache)
  })
})

describe('shelfHash', () => {
  it('ignores the order the ids arrive in', () => {
    expect(shelfHash([3, 1, 2])).toBe(shelfHash([1, 2, 3]))
  })

  it('changes when one id is swapped for another, though the count is equal', () => {
    expect(shelfHash([1, 2, 3])).not.toBe(shelfHash([1, 2, 4]))
  })

  it('does not care whether ids arrive as numbers or strings', () => {
    expect(shelfHash([1, 2])).toBe(shelfHash(['1', '2']))
  })
})

describe('trendingUsable', () => {
  const cache = (fetchedAt, adult = false) => ({
    ...emptyCache(),
    trending: { fetchedAt, adult, media: [{ id: 1 }] },
  })

  it('returns the strand while it is inside its expiry', () => {
    expect(trendingUsable(cache(NOW - 1000), false, NOW)).toBeTruthy()
  })

  it('returns null once the expiry has passed', () => {
    expect(trendingUsable(cache(NOW - TTL.trending - 1), false, NOW)).toBeNull()
  })

  it('returns null when the adult preference no longer matches', () => {
    expect(trendingUsable(cache(NOW - 1000, false), true, NOW)).toBeNull()
  })

  it('returns null when nothing is cached', () => {
    expect(trendingUsable(emptyCache(), false, NOW)).toBeNull()
  })
})

describe('seasonUsable', () => {
  const cache = (key) => ({
    ...emptyCache(),
    season: { fetchedAt: NOW - 1000, adult: false, key, media: [{ id: 1 }] },
  })

  it('returns the strand for the season it was fetched for', () => {
    expect(seasonUsable(cache('SUMMER-2026'), 'SUMMER-2026', false, NOW)).toBeTruthy()
  })

  it('returns null once the season has rolled over, even while fresh', () => {
    expect(seasonUsable(cache('SUMMER-2026'), 'FALL-2026', false, NOW)).toBeNull()
  })
})

describe('recoUsable', () => {
  const cache = (seedId) => ({
    ...emptyCache(),
    reco: { fetchedAt: NOW - 1000, seedId, seedTitle: 'Vagabond', media: [{ id: 1 }] },
  })

  it('returns the strand for the seed it was fetched for', () => {
    expect(recoUsable(cache(30002), 30002, NOW)).toBeTruthy()
  })

  it('returns null when the seed title has changed', () => {
    expect(recoUsable(cache(30002), 44489, NOW)).toBeNull()
  })
})

describe('sequelsUsable', () => {
  const cache = (hash) => ({
    ...emptyCache(),
    sequels: { fetchedAt: NOW - 1000, shelfHash: hash, items: [{ media: { id: 1 } }] },
  })

  it('returns the strand while the shelf is unchanged', () => {
    expect(sequelsUsable(cache('abc'), 'abc', NOW)).toBeTruthy()
  })

  it('returns null once the shelf has changed, even while fresh', () => {
    expect(sequelsUsable(cache('abc'), 'xyz', NOW)).toBeNull()
  })

  it('returns null once the expiry has passed', () => {
    const stale = { ...emptyCache(), sequels: { fetchedAt: NOW - TTL.sequels - 1, shelfHash: 'abc', items: [] } }
    expect(sequelsUsable(stale, 'abc', NOW)).toBeNull()
  })
})
