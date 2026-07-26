import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import {
  defaultPrefs,
  loadPrefs,
  savePrefs,
  PREFS_KEY,
  LEGACY_THEME_KEY,
} from './prefs.js'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('defaultPrefs', () => {
  it('is a complete v1 shape', () => {
    expect(defaultPrefs()).toEqual({
      version: 1,
      theme: 'system',
      reduceMotion: 'system',
      coverTilt: true,
      density: 'comfortable',
      defaultView: 'grid',
      rememberFilters: true,
      defaultSort: 'updated',
      lastFilters: null,
      completeOnLastUnit: true,
      allowAdult: false,
    })
  })
})

describe('loadPrefs', () => {
  it('returns defaults when nothing is stored', () => {
    expect(loadPrefs()).toEqual(defaultPrefs())
  })

  it('falls back to defaults on corrupt JSON', () => {
    localStorage.setItem(PREFS_KEY, '{not json')
    expect(loadPrefs()).toEqual(defaultPrefs())
  })

  it('drops unknown keys', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ version: 1, nope: true, theme: 'dark' }))
    const prefs = loadPrefs()
    expect(prefs.nope).toBeUndefined()
    expect(prefs.theme).toBe('dark')
  })

  it('fills missing keys from defaults so nothing is undefined', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ version: 1, theme: 'light' }))
    const prefs = loadPrefs()
    expect(prefs).toEqual({ ...defaultPrefs(), theme: 'light' })
    for (const value of Object.values(prefs)) {
      expect(value).not.toBeUndefined()
    }
  })

  it('rejects an out-of-range value and uses the default instead', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ version: 1, theme: 'chartreuse' }))
    expect(loadPrefs().theme).toBe('system')
  })

  it('migrates a legacy shelf.theme value once, then removes it', () => {
    localStorage.setItem(LEGACY_THEME_KEY, 'dark')
    expect(loadPrefs().theme).toBe('dark')
    expect(localStorage.getItem(LEGACY_THEME_KEY)).toBeNull()
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)).theme).toBe('dark')
  })

  it('ignores a legacy shelf.theme once real prefs exist', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...defaultPrefs(), theme: 'light' }))
    localStorage.setItem(LEGACY_THEME_KEY, 'dark')
    expect(loadPrefs().theme).toBe('light')
  })
})

describe('savePrefs', () => {
  it('round-trips', () => {
    savePrefs({ ...defaultPrefs(), density: 'compact' })
    expect(loadPrefs().density).toBe('compact')
  })

  it('returns false instead of throwing when storage rejects the write', () => {
    // `vi.spyOn(localStorage, 'setItem')` only works when `localStorage` is a
    // plain object (e.g. the MemoryStorage shim from vitest.setup.js). When
    // jsdom's real, Proxy-backed `Storage` is in play, defining an own
    // property on the instance is invisible to the proxy's internal slots,
    // so the spy's throwing implementation never actually fires. Stubbing
    // the whole global instead works under both storage implementations,
    // since `prefs.js` resolves `localStorage` at call time.
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(savePrefs(defaultPrefs())).toBe(false)
  })
})
