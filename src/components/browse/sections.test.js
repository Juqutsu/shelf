import { describe, it, expect } from 'vitest'
import { SECTIONS, sectionDates, findSection } from './sections.js'

const on = (year, month, day) => new Date(year, month, day)

describe('SECTIONS', () => {
  it('gives each tab exactly five sections', () => {
    expect(SECTIONS.anime).toHaveLength(5)
    expect(SECTIONS.manga).toHaveLength(5)
  })

  it('marks exactly trending and top as ranked, on both tabs', () => {
    for (const tab of ['anime', 'manga']) {
      const ranked = SECTIONS[tab].filter((s) => s.ranked).map((s) => s.key)
      expect(ranked).toEqual(['trending', 'top'])
    }
  })

  it('gives only top the rank layout on the list page', () => {
    for (const tab of ['anime', 'manga']) {
      const rankLayout = SECTIONS[tab].filter((s) => s.listLayout === 'rank').map((s) => s.key)
      expect(rankLayout).toEqual(['top'])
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

describe('findSection', () => {
  it('returns null for a section that does not exist on that tab', () => {
    expect(findSection('manga', 'season')).toBeNull()
    expect(findSection('anime', 'manhwa')).toBeNull()
    expect(findSection('novels', 'trending')).toBeNull()
  })
})
