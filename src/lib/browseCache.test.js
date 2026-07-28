import { describe, it, expect, beforeEach } from 'vitest'
import {
  BROWSE_KEY,
  TAB_TTL,
  emptyCache,
  loadCache,
  saveCache,
  tabUsable,
  tabPaintable,
} from './browseCache.js'

const NOW = 1_800_000_000_000

const withTab = (patch = {}) => ({
  ...emptyCache(),
  anime: {
    fetchedAt: NOW,
    adult: false,
    seasonKey: 'SUMMER-2026',
    sections: { trending: [{ id: 1 }] },
    ...patch,
  },
})

const ident = { allowAdult: false, seasonKey: 'SUMMER-2026' }

beforeEach(() => localStorage.clear())

describe('loadCache', () => {
  it('returns an empty cache when nothing is stored', () => {
    expect(loadCache()).toEqual(emptyCache())
  })

  it('treats unparseable JSON as absent', () => {
    localStorage.setItem(BROWSE_KEY, '{not json')
    expect(loadCache()).toEqual(emptyCache())
  })

  it('treats a different version as absent', () => {
    localStorage.setItem(BROWSE_KEY, JSON.stringify({ version: 99, anime: { fetchedAt: NOW } }))
    expect(loadCache()).toEqual(emptyCache())
  })

  it('round-trips through saveCache', () => {
    saveCache(withTab())
    expect(loadCache().anime.sections.trending).toEqual([{ id: 1 }])
  })
})

describe('tabUsable', () => {
  it('accepts a fresh entry whose identity matches', () => {
    expect(tabUsable(withTab(), 'anime', ident, NOW + 1000)).not.toBeNull()
  })

  it('rejects an entry older than the TTL', () => {
    expect(tabUsable(withTab(), 'anime', ident, NOW + TAB_TTL + 1)).toBeNull()
  })

  it('rejects an entry fetched under the other adult setting', () => {
    expect(tabUsable(withTab({ adult: true }), 'anime', ident, NOW)).toBeNull()
  })

  it('rejects an entry from a different season', () => {
    expect(tabUsable(withTab({ seasonKey: 'SPRING-2026' }), 'anime', ident, NOW)).toBeNull()
  })

  it('returns null for a tab that was never cached', () => {
    expect(tabUsable(emptyCache(), 'manga', ident, NOW)).toBeNull()
  })
})

describe('tabPaintable', () => {
  it('accepts a stale entry whose identity still matches', () => {
    expect(tabPaintable(withTab(), 'anime', ident)).not.toBeNull()
  })

  it('REFUSES a stale entry fetched under the other adult setting', () => {
    // Not stale — wrong. Painting it leaks adult covers past the toggle for as
    // long as the refetch takes.
    expect(tabPaintable(withTab({ adult: true }), 'anime', ident)).toBeNull()
  })

  it('refuses a stale entry from a different season', () => {
    expect(tabPaintable(withTab({ seasonKey: 'WINTER-2026' }), 'anime', ident)).toBeNull()
  })

  it('ignores the season check for manga, which has no season', () => {
    const cache = { ...emptyCache(), manga: { fetchedAt: NOW, adult: false, sections: {} } }
    expect(tabPaintable(cache, 'manga', { allowAdult: false })).not.toBeNull()
  })
})
