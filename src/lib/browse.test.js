import { describe, it, expect } from 'vitest'
import { buildOverviewQuery, buildListQuery } from './browse.js'
import { findSection, sectionDates } from '../components/browse/sections.js'

const dates = sectionDates(new Date(2026, 6, 15))

describe('buildOverviewQuery', () => {
  it('gives every section on the tab its own alias', () => {
    const query = buildOverviewQuery('anime', false, dates)
    for (const key of ['trending', 'season', 'upcoming', 'popular', 'top']) {
      expect(query).toContain(`${key}: Page(`)
    }
  })

  it('writes isAdult: false when adult content is not allowed', () => {
    expect(buildOverviewQuery('anime', false, dates)).toContain('isAdult: false')
  })

  it('omits the adult argument entirely when it is allowed', () => {
    expect(buildOverviewQuery('anime', true, dates)).not.toContain('isAdult')
  })

  it('writes each section its own sort and arguments', () => {
    const query = buildOverviewQuery('anime', false, dates)
    expect(query).toContain('sort: TRENDING_DESC')
    expect(query).toContain('sort: SCORE_DESC')
    expect(query).toContain('season: SUMMER')
    expect(query).toContain('season: FALL')
    expect(query).toContain('seasonYear: 2026')
  })

  it('quotes string arguments and leaves enums bare', () => {
    const query = buildOverviewQuery('manga', false, dates)
    expect(query).toContain('countryOfOrigin: "KR"')
    expect(query).toContain('type: MANGA')
  })
})

describe('buildListQuery', () => {
  const trending = findSection('anime', 'trending')

  it('asks for one page and its pageInfo', () => {
    const query = buildListQuery(trending, false, {})
    expect(query).toContain('pageInfo')
    expect(query).toContain('hasNextPage')
    expect(query).toContain('$page')
  })

  it('adds a genre filter as a list', () => {
    expect(buildListQuery(trending, false, { genre: 'Action' })).toContain(
      'genre_in: ["Action"]'
    )
  })

  it('adds year, format and status filters', () => {
    const query = buildListQuery(trending, false, {
      year: '2026',
      format: 'TV',
      status: 'RELEASING',
    })
    expect(query).toContain('seasonYear: 2026')
    expect(query).toContain('format: TV')
    expect(query).toContain('status: RELEASING')
  })

  it('ignores an empty or unknown filter', () => {
    const query = buildListQuery(trending, false, { genre: '', nonsense: 'x' })
    expect(query).not.toContain('genre_in')
    expect(query).not.toContain('nonsense')
  })

  it('keeps the section own arguments alongside the filters', () => {
    const query = buildListQuery(findSection('manga', 'manhwa'), false, { year: '2025' })
    expect(query).toContain('countryOfOrigin: "KR"')
    expect(query).toContain('seasonYear: 2025')
  })

  it('drops a genre that is not in the known list', () => {
    const query = buildListQuery(trending, false, { genre: 'Action") { id } evil:Page' })
    expect(query).not.toContain('evil')
    expect(query).not.toContain('genre_in')
  })

  it('drops a format or status that is not a known enum value', () => {
    const query = buildListQuery(trending, false, {
      format: 'TV) { id } evil: Page(perPage: 50) { media(sort: SCORE_DESC',
      status: 'nope',
    })
    expect(query).not.toContain('evil')
    expect(query).not.toContain('nope')
    expect(query).not.toContain('format:')
    expect(query).not.toContain('status:')
  })

  it('drops a year that is not four digits', () => {
    const query = buildListQuery(trending, false, { year: 'abc' })
    expect(query).not.toContain('NaN')
    expect(query).not.toContain('seasonYear:')
  })

  it('still accepts every legitimate filter value', () => {
    const query = buildListQuery(trending, false, {
      genre: 'Slice of Life',
      year: '2026',
      format: 'TV',
      status: 'RELEASING',
    })
    expect(query).toContain('genre_in: ["Slice of Life"]')
    expect(query).toContain('seasonYear: 2026')
    expect(query).toContain('format: TV')
    expect(query).toContain('status: RELEASING')
  })

  it('omits the adult argument on the list query when it is allowed', () => {
    expect(buildListQuery(trending, true, {})).not.toContain('isAdult')
  })
})
