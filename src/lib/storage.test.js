import { describe, it, expect, beforeEach } from 'vitest'
import {
  emptyLibrary,
  loadLibrary,
  saveLibrary,
  loadOutbox,
  saveOutbox,
  clearAllLocal,
  importLibraryFile,
  STORAGE_KEY,
  OUTBOX_KEY,
} from './storage.js'

beforeEach(() => localStorage.clear())

describe('emptyLibrary', () => {
  it('is a v2 shape', () => {
    expect(emptyLibrary()).toEqual({
      version: 2,
      entries: {},
      tombstones: {},
      cursor: null,
      userId: null,
    })
  })
})

describe('loadLibrary migration', () => {
  it('upgrades a v1 blob without losing entries', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, entries: { 42: { id: 42, title: 'Berserk' } } }),
    )
    const lib = loadLibrary()
    expect(lib.version).toBe(2)
    expect(lib.entries[42].title).toBe('Berserk')
    expect(lib.tombstones).toEqual({})
    expect(lib.cursor).toBeNull()
    expect(lib.userId).toBeNull()
  })

  it('preserves an existing v2 blob verbatim', () => {
    const stored = {
      version: 2,
      entries: { 1: { id: 1 } },
      tombstones: { 2: 1700000000000 },
      cursor: '2026-07-25T10:00:00Z',
      userId: 'abc',
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
    expect(loadLibrary()).toEqual(stored)
  })

  it('falls back to empty on corrupt JSON', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')
    expect(loadLibrary()).toEqual(emptyLibrary())
  })

  it('falls back to empty on an unknown shape', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ nope: true }))
    expect(loadLibrary()).toEqual(emptyLibrary())
  })

  it('returns empty when nothing is stored', () => {
    expect(loadLibrary()).toEqual(emptyLibrary())
  })
})

describe('outbox persistence', () => {
  it('round-trips ids as strings', () => {
    saveOutbox(['105398', 'mal-7'])
    expect(loadOutbox()).toEqual(['105398', 'mal-7'])
  })

  it('returns an empty array when unset or corrupt', () => {
    expect(loadOutbox()).toEqual([])
    localStorage.setItem(OUTBOX_KEY, 'garbage')
    expect(loadOutbox()).toEqual([])
  })
})

describe('clearAllLocal', () => {
  it('removes both the library and the outbox', () => {
    saveLibrary(emptyLibrary())
    saveOutbox(['1'])
    clearAllLocal()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(OUTBOX_KEY)).toBeNull()
  })
})

describe('importLibraryFile', () => {
  it('strips userId and cursor from an imported backup', async () => {
    const backup = {
      version: 2,
      entries: { 1: { id: 1, title: 'Berserk' } },
      tombstones: {},
      cursor: '2026-07-25T10:00:00Z',
      userId: 'someone-elses-account',
    }
    const file = new File([JSON.stringify(backup)], 'b.json', { type: 'application/json' })
    const lib = await importLibraryFile(file)
    expect(lib.userId).toBeNull()
    expect(lib.cursor).toBeNull()
    expect(lib.entries[1].title).toBe('Berserk')
  })
})
