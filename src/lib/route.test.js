import { describe, it, expect } from 'vitest'
import { parseHash, formatHash } from './route.js'

describe('parseHash', () => {
  it('reads the bare root as the shelf', () => {
    expect(parseHash('')).toEqual({ name: 'library', params: {}, query: {} })
    expect(parseHash('#/')).toEqual({ name: 'library', params: {}, query: {} })
  })

  it('reads the flat views', () => {
    expect(parseHash('#/find').name).toBe('find')
    expect(parseHash('#/pick').name).toBe('randomizer')
    expect(parseHash('#/stats').name).toBe('stats')
    expect(parseHash('#/settings').name).toBe('settings')
  })

  it('reads a browse tab', () => {
    expect(parseHash('#/browse/manga')).toEqual({
      name: 'browse',
      params: { tab: 'manga' },
      query: {},
    })
  })

  it('defaults a browse route with no tab to anime', () => {
    expect(parseHash('#/browse').params).toEqual({ tab: 'anime' })
  })

  it('rejects a tab that is not anime or manga', () => {
    expect(parseHash('#/browse/novels').params).toEqual({ tab: 'anime' })
  })

  it('reads a list route with its filters', () => {
    expect(parseHash('#/list/anime/trending?genre=Action&year=2026')).toEqual({
      name: 'list',
      params: { tab: 'anime', section: 'trending' },
      query: { genre: 'Action', year: '2026' },
    })
  })

  it('decodes percent-encoded filter values', () => {
    expect(parseHash('#/list/manga/top?genre=Slice%20of%20Life').query).toEqual({
      genre: 'Slice of Life',
    })
  })

  it('ignores a trailing slash', () => {
    expect(parseHash('#/browse/manga/').params).toEqual({ tab: 'manga' })
  })

  it('falls back to the shelf for anything unknown', () => {
    expect(parseHash('#/nonsense').name).toBe('library')
    expect(parseHash('#/list/anime').name).toBe('library')
  })
})

describe('formatHash', () => {
  it('writes the root', () => {
    expect(formatHash({ name: 'library' })).toBe('#/')
  })

  it('writes a flat view', () => {
    expect(formatHash({ name: 'find' })).toBe('#/find')
    expect(formatHash({ name: 'randomizer' })).toBe('#/pick')
  })

  it('writes a browse tab', () => {
    expect(formatHash({ name: 'browse', params: { tab: 'manga' } })).toBe('#/browse/manga')
  })

  it('writes a list route with sorted, encoded filters', () => {
    expect(
      formatHash({
        name: 'list',
        params: { tab: 'anime', section: 'trending' },
        query: { year: '2026', genre: 'Slice of Life' },
      })
    ).toBe('#/list/anime/trending?genre=Slice%20of%20Life&year=2026')
  })

  it('omits empty filter values', () => {
    expect(
      formatHash({
        name: 'list',
        params: { tab: 'anime', section: 'top' },
        query: { genre: '', year: undefined },
      })
    ).toBe('#/list/anime/top')
  })

  it('round-trips every route it can write', () => {
    const routes = [
      { name: 'library', params: {}, query: {} },
      { name: 'find', params: {}, query: {} },
      { name: 'browse', params: { tab: 'anime' }, query: {} },
      { name: 'list', params: { tab: 'manga', section: 'manhwa' }, query: { genre: 'Action' } },
    ]
    for (const route of routes) {
      expect(parseHash(formatHash(route))).toEqual(route)
    }
  })
})
