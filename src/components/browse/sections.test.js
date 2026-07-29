import { describe, it, expect } from 'vitest'
import { SECTIONS, sectionDates, findSection, sortLabel } from './sections.js'

const on = (year, month, day) => new Date(year, month, day)

describe('SECTIONS', () => {
  it('gives each tab exactly five sections', () => {
    expect(SECTIONS.anime).toHaveLength(5)
    expect(SECTIONS.manga).toHaveLength(5)
  })

  it('lays out exactly trending and top as a rank, on both tabs', () => {
    for (const tab of ['anime', 'manga']) {
      const ranked = SECTIONS[tab].filter((s) => s.display === 'rank').map((s) => s.key)
      expect(ranked).toEqual(['trending', 'top'])
    }
  })

  it('gives every section a display it knows how to render', () => {
    // The overview and the list page both switch on this one field, so an
    // unrecognised value would silently fall through to a cover grid.
    for (const tab of ['anime', 'manga']) {
      for (const s of SECTIONS[tab]) expect(['grid', 'rank']).toContain(s.display)
    }
  })

  it('types every anime section as ANIME and every manga section as MANGA', () => {
    const dates = sectionDates(on(2026, 6, 15))
    for (const s of SECTIONS.anime) expect(s.args(dates).type).toBe('ANIME')
    for (const s of SECTIONS.manga) expect(s.args(dates).type).toBe('MANGA')
  })
})

describe('section arguments', () => {
  const dates = sectionDates(on(2026, 6, 15)) // summer 2026

  it('asks the season strand for the current season', () => {
    expect(findSection('anime', 'season').args(dates)).toEqual({
      type: 'ANIME',
      season: 'SUMMER',
      seasonYear: 2026,
    })
  })

  it('asks the upcoming strand for the next season', () => {
    expect(findSection('anime', 'upcoming').args(dates)).toEqual({
      type: 'ANIME',
      season: 'FALL',
      seasonYear: 2026,
    })
  })

  it('splits manhwa and manhua by country of origin', () => {
    expect(findSection('manga', 'manhwa').args(dates).countryOfOrigin).toBe('KR')
    expect(findSection('manga', 'manhua').args(dates).countryOfOrigin).toBe('CN')
  })

  it('sorts trending by trending and top by score', () => {
    expect(findSection('anime', 'trending').sort).toBe('TRENDING_DESC')
    expect(findSection('anime', 'top').sort).toBe('SCORE_DESC')
    expect(findSection('manga', 'popular').sort).toBe('POPULARITY_DESC')
  })
})

describe('sortLabel', () => {
  it('names every sort the registry actually uses', () => {
    for (const tab of ['anime', 'manga']) {
      for (const s of SECTIONS[tab]) expect(sortLabel(s.sort)).toMatch(/^[a-z ]+$/)
    }
  })

  it('never leaks an enum underscore into copy', () => {
    // The list page prints this to the reader. The old derivation was a bare
    // replace('_DESC', ''), which would have shipped "start_date" verbatim.
    expect(sortLabel('START_DATE_DESC')).toBe('start date')
  })
})

describe('findSection', () => {
  it('returns null for a section that does not exist on that tab', () => {
    expect(findSection('manga', 'season')).toBeNull()
    expect(findSection('anime', 'manhwa')).toBeNull()
    expect(findSection('novels', 'trending')).toBeNull()
  })
})
