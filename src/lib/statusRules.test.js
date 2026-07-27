import { describe, it, expect } from 'vitest'
import { nextStatus } from './statusRules.js'

// Only the two fields the rule reads. Anything else would be noise.
const entry = (status, totalUnits = 12) => ({ status, totalUnits })

describe('nextStatus', () => {
  it('changes nothing when automation is off', () => {
    expect(nextStatus(entry('PLANNING'), 5, false)).toBe('PLANNING')
    expect(nextStatus(entry('CURRENT'), 12, false)).toBe('CURRENT')
    expect(nextStatus(entry('COMPLETED'), 0, false)).toBe('COMPLETED')
  })

  it('starts a planned title on its first unit', () => {
    expect(nextStatus(entry('PLANNING'), 1)).toBe('CURRENT')
  })

  it('leaves a planned title planned at zero progress', () => {
    expect(nextStatus(entry('PLANNING'), 0)).toBe('PLANNING')
  })

  it('completes a title on its last unit', () => {
    expect(nextStatus(entry('CURRENT'), 12)).toBe('COMPLETED')
  })

  it('completes a planned title marked finished in one go, without stopping at CURRENT', () => {
    expect(nextStatus(entry('PLANNING'), 12)).toBe('COMPLETED')
  })

  it('returns a completed title to CURRENT when progress drops below the total', () => {
    expect(nextStatus(entry('COMPLETED'), 11)).toBe('CURRENT')
  })

  it('never downgrades a started title back to PLANNING', () => {
    expect(nextStatus(entry('CURRENT'), 0)).toBe('CURRENT')
  })

  it('leaves On Hold and Dropped alone mid-run, in both directions', () => {
    expect(nextStatus(entry('PAUSED'), 5)).toBe('PAUSED')
    expect(nextStatus(entry('DROPPED'), 5)).toBe('DROPPED')
    expect(nextStatus(entry('PAUSED'), 0)).toBe('PAUSED')
    expect(nextStatus(entry('DROPPED'), 0)).toBe('DROPPED')
  })

  it('still completes On Hold and Dropped titles at the total', () => {
    // Watching the last episode of something you dropped means you finished it.
    // This is the behaviour the app already had; the start rule is what is new.
    expect(nextStatus(entry('PAUSED'), 12)).toBe('COMPLETED')
    expect(nextStatus(entry('DROPPED'), 12)).toBe('COMPLETED')
  })

  it('starts an ongoing series whose total is unknown', () => {
    expect(nextStatus(entry('PLANNING', null), 1)).toBe('CURRENT')
  })

  it('never completes a series whose total is unknown', () => {
    expect(nextStatus(entry('CURRENT', null), 999)).toBe('CURRENT')
  })

  it('leaves a completed series with an unknown total completed', () => {
    expect(nextStatus(entry('COMPLETED', null), 3)).toBe('COMPLETED')
  })

  it('treats a zero total as unknown rather than as instantly finished', () => {
    expect(nextStatus(entry('PLANNING', 0), 0)).toBe('PLANNING')
    expect(nextStatus(entry('CURRENT', 0), 0)).toBe('CURRENT')
  })
})
