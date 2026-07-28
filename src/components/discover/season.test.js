import { describe, it, expect } from 'vitest'
import { currentSeason, nextSeason, seasonKey, seasonLabel } from './season.js'

// Month is 0-indexed in the Date constructor: 0 = January, 11 = December.
const on = (year, month, day) => new Date(year, month, day)

describe('currentSeason', () => {
  it('reads January and February as winter of the same year', () => {
    expect(currentSeason(on(2026, 0, 1))).toEqual({ season: 'WINTER', seasonYear: 2026 })
    expect(currentSeason(on(2026, 1, 28))).toEqual({ season: 'WINTER', seasonYear: 2026 })
  })

  it('reads March through May as spring', () => {
    expect(currentSeason(on(2026, 2, 1))).toEqual({ season: 'SPRING', seasonYear: 2026 })
    expect(currentSeason(on(2026, 4, 31))).toEqual({ season: 'SPRING', seasonYear: 2026 })
  })

  it('reads June through August as summer', () => {
    expect(currentSeason(on(2026, 5, 1))).toEqual({ season: 'SUMMER', seasonYear: 2026 })
    expect(currentSeason(on(2026, 7, 31))).toEqual({ season: 'SUMMER', seasonYear: 2026 })
  })

  it('reads September through November as autumn', () => {
    expect(currentSeason(on(2026, 8, 1))).toEqual({ season: 'FALL', seasonYear: 2026 })
    expect(currentSeason(on(2026, 10, 30))).toEqual({ season: 'FALL', seasonYear: 2026 })
  })

  // The one rule that is easy to get wrong: December belongs to the winter
  // season that AniList labels with the FOLLOWING year.
  it('puts December in the following year\'s winter', () => {
    expect(currentSeason(on(2026, 11, 1))).toEqual({ season: 'WINTER', seasonYear: 2027 })
    expect(currentSeason(on(2026, 11, 31))).toEqual({ season: 'WINTER', seasonYear: 2027 })
  })
})

describe('seasonKey', () => {
  it('joins season and year into a cache key', () => {
    expect(seasonKey({ season: 'SUMMER', seasonYear: 2026 })).toBe('SUMMER-2026')
  })

  it('gives December a different key from November', () => {
    expect(seasonKey(currentSeason(on(2026, 10, 30)))).not.toBe(
      seasonKey(currentSeason(on(2026, 11, 1))),
    )
  })
})

describe('seasonLabel', () => {
  it('reads as a human would say it', () => {
    expect(seasonLabel({ season: 'SUMMER', seasonYear: 2026 })).toBe('Summer 2026')
    expect(seasonLabel({ season: 'FALL', seasonYear: 2027 })).toBe('Fall 2027')
  })
})

describe('nextSeason', () => {
  it('follows winter with spring in the same year', () => {
    expect(nextSeason(on(2026, 0, 15))).toEqual({ season: 'SPRING', seasonYear: 2026 })
  })

  it('follows spring with summer', () => {
    expect(nextSeason(on(2026, 3, 1))).toEqual({ season: 'SUMMER', seasonYear: 2026 })
  })

  it('follows summer with autumn', () => {
    expect(nextSeason(on(2026, 6, 30))).toEqual({ season: 'FALL', seasonYear: 2026 })
  })

  it('follows autumn with the FOLLOWING year winter', () => {
    expect(nextSeason(on(2026, 9, 1))).toEqual({ season: 'WINTER', seasonYear: 2027 })
    expect(nextSeason(on(2026, 10, 30))).toEqual({ season: 'WINTER', seasonYear: 2027 })
  })

  it('follows December — already the following year winter — with that year spring', () => {
    expect(nextSeason(on(2026, 11, 31))).toEqual({ season: 'SPRING', seasonYear: 2027 })
  })
})
