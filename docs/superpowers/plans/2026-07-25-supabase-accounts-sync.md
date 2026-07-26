# Supabase Accounts & Cross-Device Sync — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Shelf optional accounts (Google, Discord, email magic link) that sync the library, progress, scores and notes across devices, while guests keep a fully working local shelf.

**Architecture:** Local-first. The React tree keeps reading from `LibraryContext`, which keeps reading from a complete local mirror in `localStorage`. A sync engine sits underneath: local mutations enqueue an id in an outbox, the outbox flushes to Supabase, and changed rows are pulled back and reconciled by one pure last-write-wins merge with tombstones for deletes. No UI component learns that sync exists.

**Tech Stack:** Vite + React 18, Tailwind, Framer Motion, Radix UI, `@supabase/supabase-js` v2, Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-07-25-supabase-accounts-sync-design.md`

## Global Constraints

- **Entry ids may be strings.** `src/lib/jikan.js:34` builds ids as `mal-${item.mal_id}`. The DB primary key column `media_id` is `text`. Round-tripping must return numeric ids as **numbers** — `src/components/randomizer/pick.js:43` does a strict `e.id !== prevId` comparison that breaks on mixed types.
- **Two clocks, never interchanged.** `updated_at` is the client clock and decides merges. `server_updated_at` is the Postgres clock and is used only as the pull cursor.
- **Timestamps are milliseconds locally, ISO strings in the DB.** `Date.parse()` in, `new Date(ms).toISOString()` out.
- **RLS policies must carry both `using` and `with check`.** `using` alone lets a client insert rows under another user's id.
- **Explicit sign-out clears local data. An expired session never does.**
- **Copy is sentence case, active voice, and uses the app's noun: "shelf".** An action keeps its name through the flow ("Sign in" → "Signed in").
- **Visual system:** Tankōbon/Riso — paper surfaces, square corners (`rounded-card` = 3px), hairline `border-rule/…` rules, numbers in `.tabular` (Space Mono), riso pink for actions, federal blue for measured values. No glassmorphism, no glows, no pill shapes.
- Every new dependency must already be justified here: `@supabase/supabase-js`, `vitest`, `jsdom`. Nothing else.

**Deliberate refinement of the spec:** §8 of the spec says sync state is "exposed through `AuthContext`". This plan exposes it through **`LibraryContext`** instead, because that is the context that owns the data the engine mutates; `AuthContext` stays purely about identity. `Navbar` consumes both. Everything else follows the spec as written.

---

## File Structure

**Create**
| Path | Responsibility |
|---|---|
| `src/lib/supabase.js` | The Supabase client singleton and env validation. Nothing else. |
| `src/lib/sync/mapping.js` | Entry ⇄ DB row, both directions. Pure. |
| `src/lib/sync/merge.js` | Last-write-wins reconciliation with tombstones. Pure. |
| `src/lib/sync/outbox.js` | The pending-id set, its persistence, and the upsert/tombstone batch split. Pure apart from an injected persist callback. |
| `src/lib/sync/engine.js` | Orchestration: triggers, push, pull, backoff, sync state. The only file here that does I/O. |
| `src/context/AuthContext.jsx` | Session, sign-in, sign-out. Identity only. |
| `src/components/account/SignInDialog.jsx` | Provider + magic-link dialog. |
| `src/components/account/AccountMenu.jsx` | The masthead dropdown, signed in and out. |
| `src/components/account/SyncStamp.jsx` | The mono sync line under the wordmark. |
| `src/components/account/MergeDialog.jsx` | First-login reconcile choice. |
| `supabase/migrations/0001_accounts_and_entries.sql` | Schema, triggers, RLS. |

**Modify**
| Path | Change |
|---|---|
| `src/lib/storage.js` | v2 shape: `tombstones`, `cursor`, `userId`; migration; outbox persistence. |
| `src/context/LibraryContext.jsx` | Tombstone-aware `REMOVE`, new `MERGE_REMOTE` and `RESET_LOCAL` actions, outbox enqueue on every mutation, sync state in the context value. |
| `src/main.jsx` | `AuthProvider` above `LibraryProvider`. |
| `src/components/Navbar.jsx` | `SyncStamp` under the wordmark; `AccountMenu` replaces the current `…` dropdown. |
| `vite.config.js` | Vitest config block. |
| `package.json` | deps + `test` scripts. |
| `.gitignore` | already contains `.env.local` — verify only. |

---

## Task 1: Vitest and local storage v2

**Files:**
- Modify: `package.json`, `vite.config.js`
- Modify: `src/lib/storage.js`
- Create: `src/lib/storage.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `emptyLibrary() → { version: 2, entries: {}, tombstones: {}, cursor: null, userId: null }`; `loadLibrary()`, `saveLibrary(library)`, `exportLibrary(library)`, `importLibraryFile(file)` (all unchanged signatures); `loadOutbox() → string[]`, `saveOutbox(ids: string[])`, `clearAllLocal()`.

- [ ] **Step 1: Install the test toolchain**

```bash
npm install -D vitest jsdom
```

- [ ] **Step 2: Add the Vitest config and scripts**

In `vite.config.js`, add a `test` block to the exported config object (keep the existing `plugins` entry):

```js
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.js'],
  },
```

In `package.json`, add to `"scripts"`:

```json
    "test": "vitest run",
    "test:watch": "vitest"
```

- [ ] **Step 3: Write the failing tests**

Create `src/lib/storage.test.js`:

```js
import { describe, it, expect, beforeEach } from 'vitest'
import {
  emptyLibrary,
  loadLibrary,
  saveLibrary,
  loadOutbox,
  saveOutbox,
  clearAllLocal,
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
```

- [ ] **Step 4: Run the tests to verify they fail**

Run: `npm test`
Expected: FAIL — `emptyLibrary` returns the v1 shape, and `loadOutbox`/`saveOutbox`/`clearAllLocal`/`OUTBOX_KEY` are not exported.

- [ ] **Step 5: Implement v2 in `src/lib/storage.js`**

Replace the constants and `emptyLibrary`/`migrate`, and add the new exports. Keep `saveLibrary`, `exportLibrary` and `importLibraryFile` bodies as they are.

```js
export const STORAGE_KEY = 'shelf.library.v1'
export const OUTBOX_KEY = 'shelf.outbox.v1'
const CURRENT_VERSION = 2

// v2 adds three fields to the v1 shape:
//   tombstones — { [mediaId]: deletedAtMs }, so a delete made offline survives
//                until it has been pushed. Without them the next pull happily
//                resurrects anything deleted on another device.
//   cursor     — the highest server_updated_at seen, for incremental pulls.
//   userId     — whose mirror this is, so one account's shelf is never merged
//                into another's on a shared machine.
export function emptyLibrary() {
  return { version: CURRENT_VERSION, entries: {}, tombstones: {}, cursor: null, userId: null }
}

// Migration is purely additive, so a v1 blob upgrades by gaining defaults.
// Anything unrecognisable becomes an empty library — the app must always boot.
function migrate(data) {
  if (!data || typeof data !== 'object' || typeof data.entries !== 'object' || data.entries === null) {
    return emptyLibrary()
  }
  return {
    version: CURRENT_VERSION,
    entries: data.entries || {},
    tombstones: data.tombstones || {},
    cursor: data.cursor ?? null,
    userId: data.userId ?? null,
  }
}

/** Ids with local changes that have not reached the server yet. */
export function loadOutbox() {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function saveOutbox(ids) {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify([...ids].map(String)))
    return true
  } catch (err) {
    console.error('[storage] failed to save outbox:', err)
    return false
  }
}

/** Explicit sign-out only. Never call this for an expired session. */
export function clearAllLocal() {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(OUTBOX_KEY)
}
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npm test`
Expected: PASS, 9 tests.

- [ ] **Step 7: Verify the app still boots**

Run: `npm run build`
Expected: `✓ built in …` with no errors.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json vite.config.js src/lib/storage.js src/lib/storage.test.js
git commit -m "feat(storage): v2 shape with tombstones, cursor and outbox persistence"
```

---

## Task 2: Entry ⇄ row mapping

**Files:**
- Create: `src/lib/sync/mapping.js`
- Create: `src/lib/sync/mapping.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `normalizeMediaId(value) → number | string`; `entryToRow(entry, userId) → row`; `rowToEntry(row) → Entry`; `tombstoneToRow(mediaId, deletedAtMs, userId) → { media_id, deleted_at, updated_at }`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/sync/mapping.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { normalizeMediaId, entryToRow, rowToEntry, tombstoneToRow } from './mapping.js'

const USER = '11111111-2222-3333-4444-555555555555'

const fullEntry = {
  id: 105398,
  source: 'anilist',
  malId: 85143,
  type: 'MANHWA',
  title: 'Solo Leveling',
  coverImage: 'https://img/cover.jpg',
  bannerImage: 'https://img/banner.jpg',
  color: '#1a3ac7',
  totalUnits: 201,
  format: 'MANGA',
  releaseStatus: 'FINISHED',
  genres: ['Action', 'Fantasy'],
  averageScore: 84,
  year: 2018,
  status: 'COMPLETED',
  progress: 201,
  score: 9,
  notes: 'peak',
  addedAt: 1700000000000,
  updatedAt: 1700000060000,
}

describe('normalizeMediaId', () => {
  it('turns an all-digit string back into a number', () => {
    expect(normalizeMediaId('105398')).toBe(105398)
  })
  it('leaves a prefixed Jikan id alone', () => {
    expect(normalizeMediaId('mal-85143')).toBe('mal-85143')
  })
  it('passes a number through', () => {
    expect(normalizeMediaId(42)).toBe(42)
  })
})

describe('entryToRow / rowToEntry', () => {
  it('round-trips a fully populated AniList entry', () => {
    expect(rowToEntry(entryToRow(fullEntry, USER))).toEqual(fullEntry)
  })

  it('round-trips a Jikan entry and keeps its string id', () => {
    const jikan = { ...fullEntry, id: 'mal-85143', source: 'jikan' }
    const back = rowToEntry(entryToRow(jikan, USER))
    expect(back.id).toBe('mal-85143')
    expect(back).toEqual(jikan)
  })

  it('round-trips an entry whose optional fields are all null', () => {
    const sparse = {
      ...fullEntry,
      malId: null,
      coverImage: null,
      bannerImage: null,
      color: null,
      totalUnits: null,
      format: null,
      releaseStatus: null,
      genres: [],
      averageScore: null,
      year: null,
      notes: '',
    }
    expect(rowToEntry(entryToRow(sparse, USER))).toEqual(sparse)
  })

  it('writes media_id as text and timestamps as ISO strings', () => {
    const row = entryToRow(fullEntry, USER)
    expect(row.media_id).toBe('105398')
    expect(row.user_id).toBe(USER)
    expect(row.added_at).toBe('2023-11-14T22:13:20.000Z')
    expect(row.deleted_at).toBeNull()
  })
})

describe('tombstoneToRow', () => {
  it('carries only the id and the two timestamps', () => {
    expect(tombstoneToRow(105398, 1700000000000, USER)).toEqual({
      user_id: USER,
      media_id: '105398',
      deleted_at: '2023-11-14T22:13:20.000Z',
      updated_at: '2023-11-14T22:13:20.000Z',
    })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- mapping`
Expected: FAIL — `Failed to resolve import "./mapping.js"`.

- [ ] **Step 3: Implement the mapping**

Create `src/lib/sync/mapping.js`:

```js
// ---------------------------------------------------------------------------
// Entry ⇄ database row. The app speaks camelCase with millisecond timestamps;
// Postgres speaks snake_case with timestamptz. This module is the only place
// that knows both.
// ---------------------------------------------------------------------------

/**
 * `media_id` is a text column because Jikan ids look like "mal-85143" while
 * AniList ids are numeric (see src/lib/jikan.js). Coming back out, a numeric id
 * must become a Number again: src/components/randomizer/pick.js compares ids
 * with `!==`, so a stray string would silently break the anti-repeat guard.
 */
export function normalizeMediaId(value) {
  if (typeof value === 'number') return value
  return /^\d+$/.test(value) ? Number(value) : value
}

export function entryToRow(entry, userId) {
  return {
    user_id: userId,
    media_id: String(entry.id),
    source: entry.source ?? 'anilist',
    mal_id: entry.malId ?? null,
    type: entry.type,
    title: entry.title,
    cover_image: entry.coverImage ?? null,
    banner_image: entry.bannerImage ?? null,
    color: entry.color ?? null,
    total_units: entry.totalUnits ?? null,
    format: entry.format ?? null,
    release_status: entry.releaseStatus ?? null,
    genres: entry.genres ?? [],
    average_score: entry.averageScore ?? null,
    year: entry.year ?? null,
    status: entry.status,
    progress: entry.progress ?? 0,
    score: entry.score ?? 0,
    notes: entry.notes ?? '',
    added_at: new Date(entry.addedAt).toISOString(),
    updated_at: new Date(entry.updatedAt).toISOString(),
    deleted_at: null,
  }
}

export function rowToEntry(row) {
  return {
    id: normalizeMediaId(row.media_id),
    source: row.source,
    malId: row.mal_id,
    type: row.type,
    title: row.title,
    coverImage: row.cover_image,
    bannerImage: row.banner_image,
    color: row.color,
    totalUnits: row.total_units,
    format: row.format,
    releaseStatus: row.release_status,
    genres: row.genres ?? [],
    averageScore: row.average_score,
    year: row.year,
    status: row.status,
    progress: row.progress,
    score: row.score,
    notes: row.notes ?? '',
    addedAt: Date.parse(row.added_at),
    updatedAt: Date.parse(row.updated_at),
  }
}

/**
 * A deletion travels as an UPDATE, not an upsert: a local tombstone stores only
 * a timestamp, so the `not null` columns (title, type, status…) are gone and
 * there is nothing to insert with. If the row never reached the server, the
 * update matches zero rows — which is correct, there is nothing to bury.
 */
export function tombstoneToRow(mediaId, deletedAtMs, userId) {
  const iso = new Date(deletedAtMs).toISOString()
  return { user_id: userId, media_id: String(mediaId), deleted_at: iso, updated_at: iso }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- mapping`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sync/mapping.js src/lib/sync/mapping.test.js
git commit -m "feat(sync): entry to row mapping with text media ids"
```

---

## Task 3: The merge function

This is the only file in the feature with real logic density, and the one place where a bug loses data silently instead of throwing. It is pure and exhaustively tested.

**Files:**
- Create: `src/lib/sync/merge.js`
- Create: `src/lib/sync/merge.test.js`

**Interfaces:**
- Consumes: `rowToEntry` from `./mapping.js`.
- Produces:
  - `mergeEntry({ local, localTombstoneAt }, remote) → { entry, tombstone, needsPush }` where `local` is `Entry | undefined`, `localTombstoneAt` is `number | undefined`, `remote` is `{ updatedAt: number, deletedAt: number | null, entry: Entry | null }`, and the result's `entry` is `Entry | null` and `tombstone` is `number | null`.
  - `remoteFromRow(row) → { updatedAt, deletedAt, entry }`
  - `mergeLibrary({ entries, tombstones }, rows) → { entries, tombstones, pushIds: string[] }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/sync/merge.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { mergeEntry, mergeLibrary, remoteFromRow } from './merge.js'

const T1 = 1000
const T2 = 2000
const T3 = 3000

const entry = (updatedAt, extra = {}) => ({
  id: 1,
  type: 'MANGA',
  title: 'Berserk',
  status: 'CURRENT',
  progress: 10,
  score: 0,
  notes: '',
  genres: [],
  addedAt: T1,
  updatedAt,
  ...extra,
})

const liveRemote = (updatedAt, extra = {}) => ({
  updatedAt,
  deletedAt: null,
  entry: entry(updatedAt, extra),
})

const deadRemote = (updatedAt) => ({ updatedAt, deletedAt: updatedAt, entry: null })

describe('mergeEntry — live remote', () => {
  it('takes the remote when there is no local entry', () => {
    const r = mergeEntry({}, liveRemote(T2))
    expect(r.entry.updatedAt).toBe(T2)
    expect(r.needsPush).toBe(false)
    expect(r.tombstone).toBeNull()
  })

  it('takes the remote when it is newer', () => {
    const r = mergeEntry({ local: entry(T1) }, liveRemote(T2, { progress: 99 }))
    expect(r.entry.progress).toBe(99)
    expect(r.needsPush).toBe(false)
  })

  it('keeps the local entry when it is newer, and flags it for push', () => {
    const r = mergeEntry({ local: entry(T2, { progress: 55 }) }, liveRemote(T1))
    expect(r.entry.progress).toBe(55)
    expect(r.needsPush).toBe(true)
  })

  it('keeps local on an exact tie without pushing', () => {
    const r = mergeEntry({ local: entry(T2, { progress: 7 }) }, liveRemote(T2, { progress: 8 }))
    expect(r.entry.progress).toBe(7)
    expect(r.needsPush).toBe(false)
  })

  it('resurrects an entry when the remote is newer than a local tombstone', () => {
    const r = mergeEntry({ localTombstoneAt: T1 }, liveRemote(T2))
    expect(r.entry.updatedAt).toBe(T2)
    expect(r.tombstone).toBeNull()
    expect(r.needsPush).toBe(false)
  })

  it('keeps a local tombstone that is newer than the remote, and pushes the delete', () => {
    const r = mergeEntry({ localTombstoneAt: T3 }, liveRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T3)
    expect(r.needsPush).toBe(true)
  })
})

describe('mergeEntry — tombstone remote', () => {
  it('deletes locally when the tombstone is newer', () => {
    const r = mergeEntry({ local: entry(T1) }, deadRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T2)
    expect(r.needsPush).toBe(false)
  })

  it('deletes locally when there was no local entry at all', () => {
    const r = mergeEntry({}, deadRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T2)
    expect(r.needsPush).toBe(false)
  })

  it('deletes on a tie — a tombstone wins equal clocks', () => {
    const r = mergeEntry({ local: entry(T2) }, deadRemote(T2))
    expect(r.entry).toBeNull()
    expect(r.tombstone).toBe(T2)
  })

  it('keeps a strictly newer local entry and pushes it — it was re-added', () => {
    const r = mergeEntry({ local: entry(T3, { progress: 4 }) }, deadRemote(T2))
    expect(r.entry.progress).toBe(4)
    expect(r.tombstone).toBeNull()
    expect(r.needsPush).toBe(true)
  })
})

describe('mergeEntry — no remote', () => {
  it('keeps local untouched and does not push', () => {
    const r = mergeEntry({ local: entry(T1) }, null)
    expect(r.entry.updatedAt).toBe(T1)
    expect(r.needsPush).toBe(false)
  })
})

describe('mergeEntry is idempotent', () => {
  it('applying the same remote twice changes nothing', () => {
    const first = mergeEntry({ local: entry(T1) }, liveRemote(T2))
    const second = mergeEntry({ local: first.entry }, liveRemote(T2))
    expect(second.entry).toEqual(first.entry)
    expect(second.needsPush).toBe(false)
  })
})

describe('remoteFromRow', () => {
  it('reads a live row', () => {
    const r = remoteFromRow({
      media_id: '1',
      type: 'MANGA',
      title: 'Berserk',
      status: 'CURRENT',
      progress: 10,
      score: 0,
      notes: '',
      genres: [],
      added_at: '1970-01-01T00:00:01.000Z',
      updated_at: '1970-01-01T00:00:02.000Z',
      deleted_at: null,
    })
    expect(r.deletedAt).toBeNull()
    expect(r.updatedAt).toBe(2000)
    expect(r.entry.id).toBe(1)
  })

  it('reads a tombstone row without building an entry', () => {
    const r = remoteFromRow({
      media_id: '1',
      updated_at: '1970-01-01T00:00:02.000Z',
      deleted_at: '1970-01-01T00:00:02.000Z',
    })
    expect(r.entry).toBeNull()
    expect(r.deletedAt).toBe(2000)
  })
})

describe('mergeLibrary', () => {
  const row = (id, updatedAt, deleted = false) => ({
    media_id: String(id),
    type: 'MANGA',
    title: 'T' + id,
    status: 'CURRENT',
    progress: 1,
    score: 0,
    notes: '',
    genres: [],
    added_at: new Date(T1).toISOString(),
    updated_at: new Date(updatedAt).toISOString(),
    deleted_at: deleted ? new Date(updatedAt).toISOString() : null,
  })

  it('applies every row and collects the ids that still need pushing', () => {
    const local = {
      entries: { 1: entry(T3, { id: 1, progress: 42 }), 2: entry(T1, { id: 2 }) },
      tombstones: {},
    }
    const out = mergeLibrary(local, [row(1, T2), row(2, T3), row(3, T2)])

    expect(out.entries[1].progress).toBe(42) // local newer, survived
    expect(out.entries[2].updatedAt).toBe(T3) // remote newer, replaced
    expect(out.entries[3]).toBeDefined() // new from remote
    expect(out.pushIds).toEqual(['1'])
  })

  it('removes an entry when a tombstone row arrives', () => {
    const local = { entries: { 1: entry(T1, { id: 1 }) }, tombstones: {} }
    const out = mergeLibrary(local, [row(1, T2, true)])
    expect(out.entries[1]).toBeUndefined()
    expect(out.tombstones[1]).toBe(T2)
    expect(out.pushIds).toEqual([])
  })

  it('leaves untouched local entries alone', () => {
    const local = { entries: { 9: entry(T1, { id: 9 }) }, tombstones: {} }
    const out = mergeLibrary(local, [])
    expect(out.entries[9].updatedAt).toBe(T1)
    expect(out.pushIds).toEqual([])
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- merge`
Expected: FAIL — `Failed to resolve import "./merge.js"`.

- [ ] **Step 3: Implement the merge**

Create `src/lib/sync/merge.js`:

```js
import { rowToEntry } from './mapping.js'

// ---------------------------------------------------------------------------
// Reconciliation. Pure, synchronous, no I/O.
//
// The rule is last-write-wins per entry on the *client* clock (`updatedAt`),
// with deletions represented as tombstones so that a delete on one device is
// not undone by a stale copy on another.
//
// Progress is deliberately NOT merged with max(). Taking the higher chapter
// count looks smarter but silently defeats a correction downward, which people
// make often after a mis-tapped +1. Predictable beats occasionally-clever.
// ---------------------------------------------------------------------------

/** Convert a pulled DB row into the shape mergeEntry expects. */
export function remoteFromRow(row) {
  const deletedAt = row.deleted_at ? Date.parse(row.deleted_at) : null
  return {
    updatedAt: Date.parse(row.updated_at),
    deletedAt,
    entry: deletedAt ? null : rowToEntry(row),
  }
}

/**
 * Reconcile one entry.
 *
 * @param local  { local?: Entry, localTombstoneAt?: number } — the local side
 * @param remote { updatedAt, deletedAt, entry } | null
 * @returns { entry: Entry|null, tombstone: number|null, needsPush: boolean }
 *
 * `needsPush` is load-bearing. Whenever the local side wins, the server still
 * holds the older row; if that id is not re-enqueued the two devices disagree
 * forever and nothing ever repairs it.
 */
export function mergeEntry({ local, localTombstoneAt }, remote) {
  if (!remote) {
    return {
      entry: local ?? null,
      tombstone: local ? null : (localTombstoneAt ?? null),
      needsPush: false,
    }
  }

  // The local clock is the entry's own updatedAt, or the tombstone's timestamp
  // when the entry has been deleted here.
  const localClock = local ? local.updatedAt : (localTombstoneAt ?? -Infinity)

  if (remote.deletedAt != null) {
    // A tombstone wins ties: if both sides changed at the same instant, staying
    // deleted is the safer of the two, because the entry can always be re-added.
    if (remote.updatedAt >= localClock) {
      return { entry: null, tombstone: remote.deletedAt, needsPush: false }
    }
    // Local is strictly newer — the entry was re-added or edited after the
    // delete, so it survives and the server has to be told.
    if (local) return { entry: local, tombstone: null, needsPush: true }
    return { entry: null, tombstone: localTombstoneAt, needsPush: true }
  }

  if (remote.updatedAt > localClock) {
    return { entry: remote.entry, tombstone: null, needsPush: false }
  }

  if (remote.updatedAt < localClock) {
    if (local) return { entry: local, tombstone: null, needsPush: true }
    // A local tombstone outranks a live remote row: push the deletion.
    return { entry: null, tombstone: localTombstoneAt, needsPush: true }
  }

  // Exact tie. A tombstone still wins — symmetrically with the remote-tombstone
  // case above. Without this, a local delete racing a remote edit at the same
  // millisecond is silently undone, and which side wins depends on which device
  // pulled first. needsPush, because the server still holds the live row.
  if (!local && localTombstoneAt != null) {
    return { entry: null, tombstone: localTombstoneAt, needsPush: true }
  }

  // Otherwise keep what is here: the two versions are the same age anyway.
  return { entry: local ?? remote.entry, tombstone: null, needsPush: false }
}

/**
 * Apply a page of pulled rows to the local library.
 * Returns fresh objects — never mutates the input.
 */
export function mergeLibrary({ entries, tombstones }, rows) {
  const nextEntries = { ...entries }
  const nextTombstones = { ...tombstones }
  const pushIds = []

  for (const row of rows) {
    const id = String(row.media_id)
    const result = mergeEntry(
      { local: nextEntries[id], localTombstoneAt: nextTombstones[id] },
      remoteFromRow(row),
    )

    if (result.entry) {
      nextEntries[id] = result.entry
      delete nextTombstones[id]
    } else {
      delete nextEntries[id]
      if (result.tombstone != null) nextTombstones[id] = result.tombstone
    }

    if (result.needsPush) pushIds.push(id)
  }

  return { entries: nextEntries, tombstones: nextTombstones, pushIds }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- merge`
Expected: PASS, 17 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sync/merge.js src/lib/sync/merge.test.js
git commit -m "feat(sync): last-write-wins merge with tombstones"
```

---

## Task 4: The outbox

**Files:**
- Create: `src/lib/sync/outbox.js`
- Create: `src/lib/sync/outbox.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `createOutbox({ initial?, onChange? }) → { add(id), addMany(ids), size(), all(), snapshot(), drain(ids), clear() }`; `splitBatches(ids, entries, tombstones) → { upsertIds: string[], tombstoneIds: string[], orphanIds: string[] }`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/sync/outbox.test.js`:

```js
import { describe, it, expect, vi } from 'vitest'
import { createOutbox, splitBatches } from './outbox.js'

describe('createOutbox', () => {
  it('coalesces repeated enqueues of the same id', () => {
    const box = createOutbox()
    box.add(1)
    box.add(1)
    box.add('1')
    expect(box.size()).toBe(1)
    expect(box.all()).toEqual(['1'])
  })

  it('stores ids as strings so numbers and strings cannot diverge', () => {
    const box = createOutbox({ initial: [7] })
    box.add('7')
    expect(box.all()).toEqual(['7'])
  })

  it('drains exactly the snapshotted ids and keeps ones added mid-flight', () => {
    const box = createOutbox({ initial: ['a', 'b'] })
    const snapshot = box.snapshot()
    box.add('c') // enqueued while the request is in flight
    box.drain(snapshot)
    expect(box.all()).toEqual(['c'])
  })

  it('re-adding an id during a flush keeps it queued after the drain', () => {
    const box = createOutbox({ initial: ['a'] })
    const snapshot = box.snapshot()
    box.drain(snapshot)
    box.add('a')
    expect(box.all()).toEqual(['a'])
  })

  it('notifies on every change', () => {
    const onChange = vi.fn()
    const box = createOutbox({ onChange })
    box.add('x')
    box.drain(['x'])
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('clear empties the queue', () => {
    const box = createOutbox({ initial: ['a', 'b'] })
    box.clear()
    expect(box.size()).toBe(0)
  })
})

describe('splitBatches', () => {
  const entries = { 1: { id: 1 }, 2: { id: 2 } }
  const tombstones = { 3: 1700000000000 }

  it('routes live ids to upsert and dead ids to the tombstone batch', () => {
    const out = splitBatches(['1', '2', '3'], entries, tombstones)
    expect(out.upsertIds).toEqual(['1', '2'])
    expect(out.tombstoneIds).toEqual(['3'])
    expect(out.orphanIds).toEqual([])
  })

  it('reports ids that are neither, so they can be dropped instead of retried forever', () => {
    const out = splitBatches(['9'], entries, tombstones)
    expect(out.upsertIds).toEqual([])
    expect(out.tombstoneIds).toEqual([])
    expect(out.orphanIds).toEqual(['9'])
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- outbox`
Expected: FAIL — `Failed to resolve import "./outbox.js"`.

- [ ] **Step 3: Implement the outbox**

Create `src/lib/sync/outbox.js`:

```js
// ---------------------------------------------------------------------------
// The outbox holds MEDIA IDS, not mutations.
//
// Pressing +1 five times enqueues one id and pushes the final state once. That
// makes every push idempotent, so retrying after a dropped connection can never
// double-count — which is the failure a delta-based queue would have.
// ---------------------------------------------------------------------------

export function createOutbox({ initial = [], onChange = () => {} } = {}) {
  const ids = new Set(initial.map(String))
  const notify = () => onChange([...ids])

  return {
    add(id) {
      ids.add(String(id))
      notify()
    },
    addMany(list) {
      list.forEach((id) => ids.add(String(id)))
      notify()
    },
    size: () => ids.size,
    all: () => [...ids],
    /** Freeze the current set for a flush. */
    snapshot: () => [...ids],
    /**
     * Remove exactly the ids that were sent. Anything enqueued while the
     * request was in flight stays, and the next flush picks it up.
     */
    drain(sent) {
      sent.forEach((id) => ids.delete(String(id)))
      notify()
    },
    clear() {
      ids.clear()
      notify()
    },
  }
}

/**
 * Split a flush into its two batches. Live entries go up as an upsert; deleted
 * ones go up as an update, because a tombstone carries only a timestamp and the
 * row's `not null` columns no longer exist locally.
 *
 * `orphanIds` are ids that are in neither map — they can only come from a bug or
 * a hand-edited blob. They are reported so the engine can drop them rather than
 * retry them forever.
 */
export function splitBatches(ids, entries, tombstones) {
  const upsertIds = []
  const tombstoneIds = []
  const orphanIds = []

  for (const id of ids) {
    if (entries[id]) upsertIds.push(id)
    else if (tombstones[id] != null) tombstoneIds.push(id)
    else orphanIds.push(id)
  }

  return { upsertIds, tombstoneIds, orphanIds }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- outbox`
Expected: PASS, 8 tests.

- [ ] **Step 5: Run the whole suite**

Run: `npm test`
Expected: PASS, 42 tests across 4 files.

- [ ] **Step 6: Commit**

```bash
git add src/lib/sync/outbox.js src/lib/sync/outbox.test.js
git commit -m "feat(sync): id-based outbox with upsert/tombstone batch split"
```

---

## Task 5: Supabase schema, client and credentials

This task has manual steps that cannot be automated from the repo. Do them in order; the RLS probe at the end is what proves the policies are right.

**Files:**
- Create: `supabase/migrations/0001_accounts_and_entries.sql`
- Create: `src/lib/supabase.js`
- Create: `.env.example`
- Modify: `package.json`
- Verify: `.gitignore` contains `.env.local`

**Interfaces:**
- Consumes: nothing.
- Produces: `supabase` (default-configured `SupabaseClient`), `isSupabaseConfigured() → boolean`.

- [ ] **Step 1: Install the client**

```bash
npm install @supabase/supabase-js
```

- [ ] **Step 2: Write the migration**

Create `supabase/migrations/0001_accounts_and_entries.sql`:

```sql
-- ===========================================================================
-- Shelf — accounts and library entries
-- ===========================================================================

create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  avatar_url   text,
  created_at   timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.library_entries (
  user_id           uuid not null references auth.users on delete cascade,
  -- text, not bigint: Jikan ids look like 'mal-85143' (src/lib/jikan.js)
  media_id          text not null,

  source            text not null default 'anilist',
  mal_id            bigint,
  type              text not null check (type in ('MANGA','MANHWA','MANHUA','ANIME')),
  title             text not null,
  cover_image       text,
  banner_image      text,
  color             text,
  total_units       int,
  format            text,
  release_status    text,
  genres            text[] not null default '{}',
  average_score     int,
  year              int,

  status            text not null check (status in ('CURRENT','PLANNING','COMPLETED','PAUSED','DROPPED')),
  progress          int  not null default 0 check (progress >= 0),
  score             int  not null default 0 check (score between 0 and 10),
  notes             text not null default '' check (char_length(notes) <= 5000),

  added_at          timestamptz not null,
  -- client clock: decides merges
  updated_at        timestamptz not null,
  deleted_at        timestamptz,
  -- DB clock: pull cursor only. A device with a slow clock would otherwise
  -- write rows dated in the past and no one would ever pull them.
  server_updated_at timestamptz not null default now(),

  primary key (user_id, media_id)
);

create index library_entries_pull_idx
  on public.library_entries (user_id, server_updated_at);

create function public.touch_server_updated_at() returns trigger
language plpgsql as $$
begin
  new.server_updated_at = now();
  return new;
end $$;

create trigger library_entries_touch
  before insert or update on public.library_entries
  for each row execute function public.touch_server_updated_at();

-- --------------------------------------------------------------------- RLS
-- `with check` is not optional. `using` alone governs read and update; without
-- `with check` a client can INSERT rows carrying somebody else's user_id.
alter table public.profiles        enable row level security;
alter table public.library_entries enable row level security;

create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "own entries" on public.library_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

- [ ] **Step 3: Apply the migration (manual)**

Open the Supabase dashboard → SQL Editor → paste the file contents → Run.
Expected: `Success. No rows returned.`

- [ ] **Step 4: Configure the auth providers (manual)**

1. **Google** — Cloud Console → APIs & Services → OAuth consent screen (External, add yourself as a test user), then Credentials → Create OAuth client ID → Web application. Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`.
2. **Discord** — Developer Portal → New Application → OAuth2 → Redirects: the same URL. Copy Client ID and Client Secret.
3. **Supabase** → Authentication → Providers → enable Google and Discord, paste both ID/secret pairs.
4. **Supabase** → Authentication → URL Configuration → Site URL = your deployed origin (use `http://localhost:5173` for now); Additional Redirect URLs must include `http://localhost:5173`.

Magic link needs no setup. Supabase's built-in SMTP is limited to a few mails per hour and is not for production use.

- [ ] **Step 5: Write the env files**

Create `.env.example` (committed, no secrets):

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Create `.env.local` (never committed) with the real values from Supabase → Project Settings → API.

Confirm `.gitignore` already contains `.env.local`:

```bash
grep -n "env.local" .gitignore
```
Expected: a match. If not, append `.env.local`.

The anon key is safe in a client bundle — RLS is what protects the data. The **service role** key must never enter this repo.

- [ ] **Step 6: Write the client**

Create `src/lib/supabase.js`:

```js
import { createClient } from '@supabase/supabase-js'

// ---------------------------------------------------------------------------
// The Supabase client singleton. The anon key is meant to ship to browsers —
// row level security, not key secrecy, is what protects the data.
//
// When the env vars are missing the app must still boot as a guest-only local
// tracker, so we export a null client and let callers check first.
// ---------------------------------------------------------------------------

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export function isSupabaseConfigured() {
  return Boolean(url && anonKey)
}

export const supabase = isSupabaseConfigured()
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // OAuth comes back as a full redirect rather than a popup, so the
        // session lands in the URL hash and has to be picked up on load.
        detectSessionInUrl: true,
      },
    })
  : null

if (!isSupabaseConfigured()) {
  console.warn('[supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing — running local-only')
}
```

- [ ] **Step 7: Verify the build**

Run: `npm run build`
Expected: `✓ built in …`

- [ ] **Step 8: Expose the client for the RLS probe**

The probe itself needs a signed-in session, which does not exist until Task 6, so it runs in
**Task 11 Step 2**. All this task does is make it possible — add to the bottom of
`src/lib/supabase.js`:

```js
if (import.meta.env.DEV && supabase) window.__supabase = supabase
```

For reference, this is the probe Task 11 will run in the browser console:

```js
const { data: { user } } = await window.__supabase.auth.getUser()
const { error } = await window.__supabase.from('library_entries').insert({
  user_id: '00000000-0000-0000-0000-000000000000',  // deliberately not you
  media_id: 'rls-probe', type: 'MANGA', title: 'probe', status: 'PLANNING',
  added_at: new Date().toISOString(), updated_at: new Date().toISOString(),
})
console.log(error)
```

Expected: an error mentioning `row-level security policy`. If the insert **succeeds**, the `with check` clause is missing — fix the policy before going further.

- [ ] **Step 9: Commit**

```bash
git add supabase/ src/lib/supabase.js .env.example package.json package-lock.json
git commit -m "feat(supabase): schema, RLS policies and client singleton"
```

---

## Task 6: AuthContext

**Files:**
- Create: `src/context/AuthContext.jsx`
- Modify: `src/main.jsx`

**Interfaces:**
- Consumes: `supabase`, `isSupabaseConfigured` from `../lib/supabase.js`.
- Produces: `AuthProvider`, and `useAuth() → { user, session, status, isConfigured, signInWithProvider(provider), signInWithMagicLink(email), signOut() }` where `status` is `'loading' | 'signed-out' | 'signed-in' | 'expired'` and `provider` is `'google' | 'discord'`.

- [ ] **Step 1: Write the provider**

Create `src/context/AuthContext.jsx`:

```jsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabase.js'

// ---------------------------------------------------------------------------
// Identity only. Everything about syncing data lives in LibraryContext, which
// is the context that actually owns the data.
//
// `status` distinguishes 'signed-out' from 'expired' because the two must be
// handled differently downstream: signing out clears the local mirror, an
// expired session must never touch it. A dropped token refresh is not a reason
// to lose someone's shelf.
// ---------------------------------------------------------------------------

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [status, setStatus] = useState(isSupabaseConfigured() ? 'loading' : 'signed-out')

  useEffect(() => {
    if (!supabase) return

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null)
      setStatus(data.session ? 'signed-in' : 'signed-out')
    })

    // The single place the app learns about session changes: the OAuth redirect
    // coming back, silent token refreshes, and sign-out all arrive here.
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next ?? null)
      if (event === 'SIGNED_OUT') setStatus('signed-out')
      else if (next) setStatus('signed-in')
      else setStatus('expired')
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  const signInWithProvider = useCallback(async (provider) => {
    if (!supabase) throw new Error('Sign-in is unavailable: Supabase is not configured.')
    // A full redirect rather than a popup — popups are unreliable on mobile.
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    })
    if (error) throw error
  }, [])

  const signInWithMagicLink = useCallback(async (email) => {
    if (!supabase) throw new Error('Sign-in is unavailable: Supabase is not configured.')
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) throw error
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }, [])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      status,
      isConfigured: isSupabaseConfigured(),
      signInWithProvider,
      signInWithMagicLink,
      signOut,
    }),
    [session, status, signInWithProvider, signInWithMagicLink, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
```

- [ ] **Step 2: Mount it above LibraryProvider**

Replace the render call in `src/main.jsx`:

```jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { LibraryProvider } from './context/LibraryContext.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <LibraryProvider>
          <App />
        </LibraryProvider>
      </AuthProvider>
    </ThemeProvider>
  </React.StrictMode>,
)
```

- [ ] **Step 3: Verify the app still boots signed out**

Run: `npm run dev`, open `http://localhost:5173`.
Expected: the shelf renders exactly as before, console shows no errors.

- [ ] **Step 4: Commit**

```bash
git add src/context/AuthContext.jsx src/main.jsx
git commit -m "feat(auth): session context with OAuth and magic link"
```

---

## Task 7: LibraryContext — tombstones, remote merge, outbox wiring

**Files:**
- Modify: `src/context/LibraryContext.jsx`

**Interfaces:**
- Consumes: `loadLibrary`, `saveLibrary`, `loadOutbox`, `saveOutbox`, `clearAllLocal` from `../lib/storage.js`; `createOutbox` from `../lib/sync/outbox.js`; `mergeLibrary` from `../lib/sync/merge.js`; `useAuth` from `./AuthContext.jsx`.
- Produces: the existing context value plus `library` (the raw v2 object), `outbox`, `pendingCount`, `applyRemoteRows(rows, cursor) → string[]` (returns the ids the merge decided need pushing), `setCursor(cursor)`, `setUserId(userId)`, `resetLocal()`, `replaceAll(library)`.

**Ordering hazard:** every `useCallback` this task adds must be declared *before* any `useEffect` that names it in a dependency array. Dependency arrays are evaluated during render, so a callback declared below its consumer throws a temporal-dead-zone `ReferenceError` on first paint. Declare in this order: refs → state → outbox → callbacks → effects.

- [ ] **Step 1: Make REMOVE write a tombstone**

In `src/context/LibraryContext.jsx`, replace the `REMOVE` case:

```js
    case 'REMOVE': {
      const next = { ...state.entries }
      delete next[action.id]
      // A tombstone, not just a deletion: without it the next pull from another
      // device happily resurrects what was deleted here.
      return {
        ...state,
        entries: next,
        tombstones: { ...state.tombstones, [action.id]: now() },
      }
    }
```

- [ ] **Step 2: Add the sync-facing actions**

Add these cases to the reducer, next to `REPLACE_ALL`:

```js
    case 'MERGE_REMOTE': {
      const { entries, tombstones } = mergeLibrary(state, action.rows)
      return { ...state, entries, tombstones, cursor: action.cursor ?? state.cursor }
    }

    case 'SET_CURSOR':
      return { ...state, cursor: action.cursor }

    case 'SET_USER_ID':
      return { ...state, userId: action.userId }

    case 'RESET_LOCAL':
      return emptyLibrary()
```

Add the imports at the top of the file:

```js
import {
  loadLibrary,
  saveLibrary,
  exportLibrary,
  importLibraryFile,
  emptyLibrary,
  loadOutbox,
  saveOutbox,
  clearAllLocal,
} from '../lib/storage.js'
import { createOutbox } from '../lib/sync/outbox.js'
import { mergeLibrary } from '../lib/sync/merge.js'
```

- [ ] **Step 3: Create the outbox and enqueue on every mutation**

Inside `LibraryProvider`, after the `useReducer` line:

```jsx
  // One outbox per provider instance, seeded from localStorage so changes made
  // before a reload are not lost. Persisting on every change is cheap: it is a
  // short array of ids, not the library.
  const outboxRef = useRef(null)
  if (!outboxRef.current) {
    outboxRef.current = createOutbox({
      initial: loadOutbox(),
      onChange: (ids) => {
        saveOutbox(ids)
        setPendingCount(ids.length)
      },
    })
  }
  const outbox = outboxRef.current
  const [pendingCount, setPendingCount] = useState(() => loadOutbox().length)
```

Add `useRef` to the React import at the top of the file.

Then wrap each mutating action so it also enqueues. Replace the existing action callbacks with:

```jsx
  const enqueue = useCallback((id) => outbox.add(id), [outbox])

  const addEntry = useCallback(
    (media, status) => {
      dispatch({ type: 'ADD', media, status })
      enqueue(media.id)
    },
    [enqueue],
  )
  const removeEntry = useCallback(
    (id) => {
      dispatch({ type: 'REMOVE', id })
      enqueue(id)
    },
    [enqueue],
  )
  const updateProgress = useCallback(
    (id, progress) => {
      dispatch({ type: 'SET_PROGRESS', id, progress })
      enqueue(id)
    },
    [enqueue],
  )
  const setStatus = useCallback(
    (id, status) => {
      dispatch({ type: 'SET_STATUS', id, status })
      enqueue(id)
    },
    [enqueue],
  )
  const setScore = useCallback(
    (id, score) => {
      dispatch({ type: 'SET_SCORE', id, score })
      enqueue(id)
    },
    [enqueue],
  )
  const setNotes = useCallback(
    (id, notes) => {
      dispatch({ type: 'SET_NOTES', id, notes })
      enqueue(id)
    },
    [enqueue],
  )
```

- [ ] **Step 4: Add the sync-facing helpers to the context value**

```jsx
  /**
   * Apply a pulled page. Returns the ids the merge decided are newer locally —
   * those must be re-enqueued or the server never learns about them and the two
   * devices disagree forever.
   */
  const applyRemoteRows = useCallback(
    (rows, cursor) => {
      const { pushIds } = mergeLibrary(stateRef.current, rows)
      dispatch({ type: 'MERGE_REMOTE', rows, cursor })
      if (pushIds.length) outbox.addMany(pushIds)
      return pushIds
    },
    [outbox],
  )

  const setCursor = useCallback((cursor) => dispatch({ type: 'SET_CURSOR', cursor }), [])
  const setUserId = useCallback((userId) => dispatch({ type: 'SET_USER_ID', userId }), [])

  /** Explicit sign-out only. Never call this for an expired session. */
  const resetLocal = useCallback(() => {
    outbox.clear()
    clearAllLocal()
    dispatch({ type: 'RESET_LOCAL' })
  }, [outbox])

  const replaceAll = useCallback((library) => dispatch({ type: 'REPLACE_ALL', library }), [])
```

`applyRemoteRows` needs the current state without re-creating itself on every change, so add a ref that tracks it, right after the reducer:

```jsx
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])
```

Add all of these to the `useMemo` value object and to its dependency array:
`library: state, outbox, pendingCount, applyRemoteRows, setCursor, setUserId, resetLocal, replaceAll`.

- [ ] **Step 5: Import fires a sync too**

`doImport` currently dispatches `REPLACE_ALL`. Make imported entries reach the server by enqueueing them all:

```jsx
  const doImport = useCallback(
    async (file) => {
      const library = await importLibraryFile(file)
      dispatch({ type: 'REPLACE_ALL', library })
      outbox.addMany(Object.keys(library.entries))
      return Object.keys(library.entries).length
    },
    [outbox],
  )
```

- [ ] **Step 6: Verify manually**

Run: `npm run dev`. In the browser:
1. Add a title → `localStorage['shelf.outbox.v1']` contains its id.
2. Remove it → `localStorage['shelf.library.v1']` has it under `tombstones`, not `entries`, and the id is still in the outbox.
3. Reload → the tombstone and the outbox survive.

- [ ] **Step 7: Run the suite and build**

Run: `npm test && npm run build`
Expected: 42 tests PASS, build succeeds.

- [ ] **Step 8: Commit**

```bash
git add src/context/LibraryContext.jsx
git commit -m "feat(library): tombstones, remote merge and outbox enqueueing"
```

---

## Task 8: The sync engine

**Files:**
- Create: `src/lib/sync/engine.js`

**Interfaces:**
- Consumes: `supabase`; `entryToRow`, `tombstoneToRow` from `./mapping.js`; `splitBatches` from `./outbox.js`.
- Produces: `createEngine({ userId, getLibrary, getOutbox, applyRemoteRows, setCursor, onState }) → { pull(), flush(), syncNow(), start(), stop() }` and the state values `'idle' | 'syncing' | 'offline' | 'error'`.

- [ ] **Step 1: Write the engine**

Create `src/lib/sync/engine.js`:

```js
import { supabase } from '../supabase.js'
import { entryToRow, tombstoneToRow } from './mapping.js'
import { splitBatches } from './outbox.js'

// ---------------------------------------------------------------------------
// Orchestration. The only file in src/lib/sync that touches the network.
//
// Pull is incremental on `server_updated_at`. Push sends whole current entry
// states for queued ids, in two batches: an upsert for live entries and an
// update for tombstones (a tombstone has no title/type/status left to insert).
// ---------------------------------------------------------------------------

const PAGE_SIZE = 500
const CHUNK = 200
const BACKOFF_MS = [2000, 4000, 8000, 16000, 32000, 60000]
const FOCUS_COOLDOWN_MS = 30000
const PUSH_DEBOUNCE_MS = 1500
const MAX_ROW_ATTEMPTS = 3

export function createEngine({
  userId,
  getLibrary,
  getOutbox,
  applyRemoteRows,
  setCursor,
  onState,
}) {
  let stopped = false
  let inFlight = false
  let failures = 0
  let lastFocusPull = 0
  let pushTimer = null
  const rowAttempts = new Map() // media_id → failed attempts, for poison-pill ids

  const setState = (state, extra) => onState?.(state, extra)

  const backoff = () => BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)]

  // ------------------------------------------------------------------ pull
  async function pull() {
    if (!supabase || stopped) return
    let cursor = getLibrary().cursor

    for (;;) {
      let query = supabase
        .from('library_entries')
        .select('*')
        .order('server_updated_at', { ascending: true })
        .limit(PAGE_SIZE)

      // A null cursor means a fresh device: no filter at all, i.e. full download.
      // The comparison is >= rather than >: re-merging a row is harmless because
      // the merge is idempotent, whereas skipping one because two writes shared a
      // timestamp would desynchronise the devices permanently.
      if (cursor) query = query.gte('server_updated_at', cursor)

      const { data, error } = await query
      if (error) throw error
      if (!data.length) break

      cursor = data[data.length - 1].server_updated_at
      applyRemoteRows(data, cursor)

      if (data.length < PAGE_SIZE) break
    }

    setCursor(cursor)
  }

  // ------------------------------------------------------------------ push
  async function flush() {
    if (!supabase || stopped) return
    const outbox = getOutbox()
    const snapshot = outbox.snapshot()
    if (!snapshot.length) return

    const { entries, tombstones } = getLibrary()
    const { upsertIds, tombstoneIds, orphanIds } = splitBatches(snapshot, entries, tombstones)

    for (let i = 0; i < upsertIds.length; i += CHUNK) {
      const rows = upsertIds.slice(i, i + CHUNK).map((id) => entryToRow(entries[id], userId))
      const { error } = await supabase
        .from('library_entries')
        .upsert(rows, { onConflict: 'user_id,media_id' })
      if (error) throw tagRows(error, upsertIds.slice(i, i + CHUNK))
    }

    for (const id of tombstoneIds) {
      const row = tombstoneToRow(id, tombstones[id], userId)
      const { error } = await supabase
        .from('library_entries')
        .update({ deleted_at: row.deleted_at, updated_at: row.updated_at })
        .eq('media_id', row.media_id)
      if (error) throw tagRows(error, [id])
    }

    // Ids in neither map can only come from a bug or a hand-edited blob. Drop
    // them rather than retry them forever.
    if (orphanIds.length) console.warn('[sync] dropping unknown ids from outbox:', orphanIds)

    // Remove exactly what was sent. Ids enqueued mid-flight stay queued.
    outbox.drain(snapshot)
    orphanIds.forEach((id) => rowAttempts.delete(id))
  }

  function tagRows(error, ids) {
    error.shelfRowIds = ids
    return error
  }

  /** A row the server rejects repeatedly must not block the rest of the queue. */
  function quarantine(error) {
    const ids = error?.shelfRowIds ?? []
    const dropped = []
    for (const id of ids) {
      const n = (rowAttempts.get(id) ?? 0) + 1
      rowAttempts.set(id, n)
      if (n >= MAX_ROW_ATTEMPTS) {
        getOutbox().drain([id])
        rowAttempts.delete(id)
        dropped.push(id)
      }
    }
    return dropped
  }

  // ------------------------------------------------------------ orchestration
  async function syncNow() {
    if (!supabase || stopped || inFlight) return
    inFlight = true
    setState('syncing')
    try {
      await flush()
      await pull()
      await flush() // a pull can decide local is newer and re-enqueue ids
      failures = 0
      rowAttempts.clear()
      setState('idle', { at: Date.now() })
    } catch (error) {
      const dropped = quarantine(error)
      failures += 1
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      setState(offline ? 'offline' : 'error', { error, dropped })
      if (!offline && !stopped) setTimeout(() => !stopped && syncNow(), backoff())
    } finally {
      inFlight = false
    }
  }

  const schedulePush = () => {
    clearTimeout(pushTimer)
    pushTimer = setTimeout(syncNow, PUSH_DEBOUNCE_MS)
  }

  const onFocus = () => {
    const now = Date.now()
    if (now - lastFocusPull < FOCUS_COOLDOWN_MS) return
    lastFocusPull = now
    syncNow()
  }

  const onOnline = () => {
    failures = 0
    syncNow()
  }

  return {
    pull,
    flush,
    syncNow,
    schedulePush,
    start() {
      window.addEventListener('focus', onFocus)
      window.addEventListener('online', onOnline)
      syncNow()
    },
    stop() {
      stopped = true
      clearTimeout(pushTimer)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
    },
  }
}
```

- [ ] **Step 2: Wire the engine into LibraryProvider**

In `src/context/LibraryContext.jsx`, add the imports and the effect:

```jsx
import { createEngine } from '../lib/sync/engine.js'
import { useAuth } from './AuthContext.jsx'
```

Inside `LibraryProvider`:

```jsx
  const { user, status: authStatus } = useAuth()
  const [syncState, setSyncState] = useState('idle')
  const [lastSyncedAt, setLastSyncedAt] = useState(null)
  const engineRef = useRef(null)

  useEffect(() => {
    if (!user) {
      engineRef.current?.stop()
      engineRef.current = null
      setSyncState('idle')
      return
    }

    const engine = createEngine({
      userId: user.id,
      getLibrary: () => stateRef.current,
      getOutbox: () => outbox,
      applyRemoteRows,
      setCursor,
      onState: (state, extra) => {
        setSyncState(state)
        if (state === 'idle' && extra?.at) setLastSyncedAt(extra.at)
      },
    })
    engineRef.current = engine
    engine.start()
    return () => engine.stop()
  }, [user, outbox, applyRemoteRows, setCursor])

  // Every local mutation nudges the debounced push.
  useEffect(() => {
    if (pendingCount > 0) engineRef.current?.schedulePush()
  }, [pendingCount])
```

Add `syncState`, `lastSyncedAt`, and `syncNow: () => engineRef.current?.syncNow()` to the context value and dependency array.

- [ ] **Step 3: Verify manually**

Run `npm run dev`, sign in through the console for now:

```js
await window.__supabase.auth.signInWithOtp({ email: 'you@example.com' })
```

Follow the emailed link. Then:
1. Add a title → it appears in Supabase → Table Editor → `library_entries`.
2. Remove it → the row's `deleted_at` fills in; it is not deleted outright.
3. Edit a row's `progress` directly in the Table Editor, then refocus the tab → the change appears in the app.

- [ ] **Step 4: Run the suite and build**

Run: `npm test && npm run build`
Expected: 42 tests PASS, build succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sync/engine.js src/context/LibraryContext.jsx
git commit -m "feat(sync): push/pull engine with backoff and row quarantine"
```

---

## Task 9: First-login reconcile and the merge dialog

**Files:**
- Create: `src/components/account/MergeDialog.jsx`
- Modify: `src/context/LibraryContext.jsx`

**Interfaces:**
- Consumes: `useAuth`, `useLibrary`.
- Produces: `MergeDialog({ localCount, accountCount, onMerge, onKeepAccount, onExport })`; and from `LibraryContext`, `reconcile` state `{ needed: boolean, localCount: number, accountCount: number }` plus `resolveReconcile('merge' | 'keep-account')`.

- [ ] **Step 1: Add the reconcile decision to LibraryProvider**

The rule from the spec, in code. Add inside `LibraryProvider`:

```jsx
  const [reconcile, setReconcile] = useState(null)

  // Runs once per sign-in, before the engine starts syncing.
  useEffect(() => {
    if (!user || !supabase) return
    let cancelled = false

    ;(async () => {
      const local = stateRef.current
      const localCount = Object.keys(local.entries).length

      // A mirror belonging to somebody else is discarded, never merged.
      if (local.userId && local.userId !== user.id) {
        resetLocal()
        setUserId(user.id)
        return
      }

      const { count, error } = await supabase
        .from('library_entries')
        .select('media_id', { count: 'exact', head: true })
        .is('deleted_at', null)
      if (error || cancelled) return

      if (localCount > 0 && count > 0) {
        setReconcile({ needed: true, localCount, accountCount: count })
      } else {
        setUserId(user.id)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user, resetLocal, setUserId])

  const resolveReconcile = useCallback(
    (choice) => {
      if (choice === 'keep-account') {
        // Drop the guest entries, then pull the account fresh.
        outbox.clear()
        dispatch({ type: 'RESET_LOCAL' })
      } else {
        // Merge: every local entry is a candidate, so queue them all. The merge
        // in the engine's pull decides per entry which side actually wins.
        outbox.addMany(Object.keys(stateRef.current.entries))
      }
      setUserId(user.id)
      setReconcile(null)
    },
    [outbox, setUserId, user],
  )
```

Import `supabase` at the top of the file. Add `reconcile` and `resolveReconcile` to the context value and dependency array.

Gate the engine on the decision — change the engine effect's guard from `if (!user)` to:

```jsx
    if (!user || reconcile?.needed) {
```

and add `reconcile` to that effect's dependency array. The engine must not sync until the ambiguity is resolved.

- [ ] **Step 2: Build the dialog**

Create `src/components/account/MergeDialog.jsx`:

```jsx
import * as Dialog from '@radix-ui/react-dialog'
import { motion } from 'framer-motion'
import { Download } from 'lucide-react'
import { SectionHead } from '../ui/SectionHead.jsx'

/**
 * Shown once, only when both the guest shelf and the account shelf have
 * entries. "Keep only local" is deliberately not offered: it would silently
 * overwrite a populated account, and that is unrecoverable.
 */
export function MergeDialog({ localCount, accountCount, onMerge, onKeepAccount, onExport }) {
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          />
        </Dialog.Overlay>
        <Dialog.Content asChild onEscapeKeyDown={(e) => e.preventDefault()}>
          <motion.div
            className="fixed inset-0 z-[95] mx-auto my-auto h-fit w-[min(94vw,30rem)] border border-rule/20 bg-paper-2 p-6 shadow-plate"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <Dialog.Title className="fs-wide text-[20px] font-extrabold leading-tight text-ink">
              You have two shelves
            </Dialog.Title>
            <Dialog.Description className="mt-3 text-sm leading-relaxed text-ink-muted">
              This device has volumes that aren't in your account yet.
            </Dialog.Description>

            <SectionHead label="Counts" className="mt-6" />
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <div className="border-t-[3px] border-rule/20 pt-2">
                <dt className="eyebrow">On this device</dt>
                <dd className="tabular mt-1 text-2xl font-bold text-ink">{localCount}</dd>
              </div>
              <div className="border-t-[3px] border-riso pt-2">
                <dt className="eyebrow">In your account</dt>
                <dd className="tabular mt-1 text-2xl font-bold text-ink">{accountCount}</dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-col gap-2">
              <button onClick={onMerge} className="btn-riso w-full">
                Merge both shelves
              </button>
              <button onClick={onKeepAccount} className="btn-plain w-full">
                Keep only the account shelf
              </button>
              <button
                onClick={onExport}
                className="fs-narrow mt-1 inline-flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted underline decoration-rule/30 underline-offset-4 transition hover:text-ink hover:decoration-riso"
              >
                <Download className="h-3.5 w-3.5" />
                Download this device's shelf first
              </button>
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
```

- [ ] **Step 3: Render it from App**

In `src/App.jsx`, add the import and render it above the other modals:

```jsx
import { MergeDialog } from './components/account/MergeDialog.jsx'
```

Inside `App`, next to the existing modal blocks:

```jsx
        {reconcile?.needed && (
          <MergeDialog
            localCount={reconcile.localCount}
            accountCount={reconcile.accountCount}
            onMerge={() => resolveReconcile('merge')}
            onKeepAccount={() => resolveReconcile('keep-account')}
            onExport={exportLibrary}
          />
        )}
```

with `const { reconcile, resolveReconcile, exportLibrary } = useLibrary()` at the top of `App`, and `import { useLibrary } from './context/LibraryContext.jsx'`.

- [ ] **Step 4: Verify all three paths manually**

1. Signed out with an empty shelf → sign in → no dialog, account pulls in.
2. Signed out with 3 local titles, empty account → sign in → no dialog, the 3 appear in Supabase.
3. Signed out with local titles, account already has titles → sign in → dialog appears. Test both buttons on separate runs (clear `localStorage` between).

- [ ] **Step 5: Commit**

```bash
git add src/components/account/MergeDialog.jsx src/context/LibraryContext.jsx src/App.jsx
git commit -m "feat(auth): first-login reconcile with merge dialog"
```

---

## Task 10: Account interface

**Files:**
- Create: `src/components/account/SignInDialog.jsx`
- Create: `src/components/account/AccountMenu.jsx`
- Create: `src/components/account/SyncStamp.jsx`
- Modify: `src/components/Navbar.jsx`
- Modify: `src/context/LibraryContext.jsx` (guest nudge flag)

**Interfaces:**
- Consumes: `useAuth`, `useLibrary`, `useToast`.
- Produces: `SignInDialog({ open, onOpenChange })`, `AccountMenu()`, `SyncStamp()`.

- [ ] **Step 1: Build the sync stamp**

Create `src/components/account/SyncStamp.jsx`:

```jsx
import { useLibrary } from '../../context/LibraryContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'

/**
 * The library-card stamp. The masthead already sets a mono line under the
 * wordmark ("24 VOLUMES"); signed in, that line also records when the shelf was
 * last stamped — the way the card in the back of a library book does. No badge,
 * no spinner ring.
 *
 * The component renders its own leading separator so the masthead can drop it in
 * without knowing whether it will show anything.
 */
function Stamp({ children, className = '' }) {
  return <span className={className}> · {children}</span>
}

export function SyncStamp() {
  const { user, status } = useAuth()
  const { syncState, lastSyncedAt, pendingCount, syncNow } = useLibrary()

  if (!user) {
    if (status === 'expired') return <Stamp className="text-riso">SESSION EXPIRED</Stamp>
    return null
  }

  if (syncState === 'syncing') return <Stamp>SYNCING…</Stamp>

  if (syncState === 'offline') {
    return <Stamp>OFFLINE{pendingCount > 0 ? ` · ${pendingCount} PENDING` : ''}</Stamp>
  }

  if (syncState === 'error') {
    return (
      <Stamp>
        <button onClick={syncNow} className="text-riso underline underline-offset-2">
          SYNC FAILED
        </button>
      </Stamp>
    )
  }

  if (!lastSyncedAt) return <Stamp>SYNCED</Stamp>

  const time = new Date(lastSyncedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
  return <Stamp>SYNCED {time}</Stamp>
}
```

- [ ] **Step 2: Build the sign-in dialog**

Create `src/components/account/SignInDialog.jsx`:

```jsx
import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { motion } from 'framer-motion'
import { X, Mail, ArrowRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../ui/Toast.jsx'

/**
 * Provider marks are set monochrome in ink rather than in brand colours. Google's
 * guidelines prefer their coloured mark; colour here would break the two-ink
 * system the whole app is built on. A deliberate trade for a personal project.
 */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M12 11v2.8h4c-.2 1-1.3 3-4 3a4.4 4.4 0 0 1 0-8.8c1.4 0 2.3.6 2.8 1.1l1.9-1.9A7 7 0 1 0 12 19c4 0 6.7-2.8 6.7-6.8 0-.5 0-.8-.1-1.2H12z" />
    </svg>
  )
}

function DiscordMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M19.3 5.4A16 16 0 0 0 15.4 4l-.3.6a12 12 0 0 1 3.4 1.7 12.5 12.5 0 0 0-10.9 0A12 12 0 0 1 11 4.6L8.6 4a16 16 0 0 0-3.9 1.4C2.2 9.1 1.5 12.7 1.9 16.2A16 16 0 0 0 6.7 18l1-1.4a10 10 0 0 1-1.6-.8l.4-.3a11.4 11.4 0 0 0 9.8 0l.4.3a10 10 0 0 1-1.6.8l1 1.4a16 16 0 0 0 4.8-1.8c.5-4-.6-7.6-2.6-10.8zM8.7 14.2c-.9 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2zm6.6 0c-1 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2z" />
    </svg>
  )
}

export function SignInDialog({ open, onOpenChange }) {
  const { signInWithProvider, signInWithMagicLink, isConfigured } = useAuth()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  const provider = async (name) => {
    try {
      await signInWithProvider(name)
    } catch (err) {
      toast(err.message || `Could not reach ${name}. Try again.`, 'error')
    }
  }

  const magicLink = async (e) => {
    e.preventDefault()
    if (!email.trim()) return
    setSending(true)
    try {
      await signInWithMagicLink(email.trim())
      setSent(true)
    } catch (err) {
      toast(err.message || 'Could not send the link. Check the address.', 'error')
    } finally {
      setSending(false)
    }
  }

  const row =
    'flex w-full items-center gap-3 border border-rule/20 px-4 py-3 text-left text-sm ' +
    'font-semibold text-ink transition hover:bg-rule/[0.07] hover:border-rule/40'

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          />
        </Dialog.Overlay>
        <Dialog.Content asChild>
          <motion.div
            className="fixed inset-0 z-[95] mx-auto my-auto h-fit w-[min(94vw,26rem)] border border-rule/20 bg-paper-2 p-6 shadow-plate"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <Dialog.Close asChild>
              <button
                className="absolute right-4 top-4 grid h-8 w-8 place-items-center border border-rule/20 text-ink-muted transition hover:bg-rule/[0.07] hover:text-ink"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </Dialog.Close>

            <Dialog.Title className="fs-wide pr-10 text-[22px] font-extrabold leading-tight text-ink">
              Keep your shelf
            </Dialog.Title>
            <Dialog.Description className="mt-3 text-sm leading-relaxed text-ink-muted">
              Sign in and your shelf follows you to every device. Everything here stays yours —
              nothing is shared.
            </Dialog.Description>

            {!isConfigured ? (
              <p className="mt-6 border-l-[3px] border-l-riso bg-rule/[0.05] px-3 py-2 text-sm text-ink-muted">
                Accounts aren't configured on this build. The shelf keeps working on this device.
              </p>
            ) : sent ? (
              <p className="mt-6 border-l-[3px] border-l-[var(--st-COMPLETED)] bg-rule/[0.05] px-3 py-3 text-sm text-ink">
                Link sent to {email}. Open it on this device to finish signing in.
              </p>
            ) : (
              <div className="mt-6 space-y-2">
                <button onClick={() => provider('google')} className={row}>
                  <GoogleMark /> Continue with Google
                </button>
                <button onClick={() => provider('discord')} className={row}>
                  <DiscordMark /> Continue with Discord
                </button>

                <form onSubmit={magicLink} className="flex gap-2 pt-2">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="field py-2.5 pl-9 text-sm"
                    />
                  </div>
                  <button type="submit" disabled={sending} className="btn-riso shrink-0 px-3">
                    <ArrowRight className="h-4 w-4" />
                    <span className="sr-only">Send sign-in link</span>
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
```

- [ ] **Step 3: Build the account menu**

Create `src/components/account/AccountMenu.jsx`:

```jsx
import { useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { MoreHorizontal, Download, Upload, LogOut, RefreshCw, LogIn } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { useToast } from '../ui/Toast.jsx'
import { SignInDialog } from './SignInDialog.jsx'

const ITEM =
  'flex cursor-pointer select-none items-center gap-2.5 px-2.5 py-2 text-sm text-ink-muted ' +
  'outline-none data-[highlighted]:bg-rule/[0.08] data-[highlighted]:text-ink'

export function AccountMenu({ fileRef, onImportClick }) {
  const { user, signOut } = useAuth()
  const { exportLibrary, resetLocal, pendingCount, syncNow } = useLibrary()
  const toast = useToast()
  const [signInOpen, setSignInOpen] = useState(false)

  const handleSignOut = async () => {
    // Signing out clears the local mirror, so unpushed work would be lost.
    if (pendingCount > 0) {
      const stay = !window.confirm(
        `${pendingCount} change${pendingCount === 1 ? '' : 's'} haven't been uploaded yet. Sign out anyway?`,
      )
      if (stay) return
    }
    try {
      await signOut()
      resetLocal()
      toast('Signed out', 'info')
    } catch (err) {
      toast(err.message || 'Could not sign out. Try again.', 'error')
    }
  }

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            className="grid h-9 w-9 place-items-center border border-rule/20 text-ink-muted transition hover:bg-rule/[0.07] hover:text-ink data-[state=open]:bg-rule/[0.07]"
            aria-label="Account and backup options"
          >
            {user ? <Avatar user={user} /> : <MoreHorizontal size={17} />}
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="z-[80] min-w-[15rem] border border-rule/15 bg-paper-2 p-1 shadow-plate data-[state=open]:animate-ink-in"
          >
            {user ? (
              <>
                <p className="fs-narrow truncate px-2.5 pb-2 pt-1.5 text-[11px] text-ink-muted">
                  {user.email}
                </p>
                <DropdownMenu.Item className={ITEM} onSelect={() => syncNow()}>
                  <RefreshCw className="h-4 w-4" /> Sync now
                </DropdownMenu.Item>
              </>
            ) : (
              <DropdownMenu.Item className={ITEM} onSelect={() => setSignInOpen(true)}>
                <LogIn className="h-4 w-4" /> Sign in
              </DropdownMenu.Item>
            )}

            <DropdownMenu.Separator className="my-1 h-px bg-rule/12" />

            <DropdownMenu.Item
              className={ITEM}
              onSelect={() => {
                exportLibrary()
                toast('Backup saved to your downloads', 'success')
              }}
            >
              <Download className="h-4 w-4" /> Export backup
            </DropdownMenu.Item>
            <DropdownMenu.Item className={ITEM} onSelect={onImportClick}>
              <Upload className="h-4 w-4" /> Import backup
            </DropdownMenu.Item>

            {user && (
              <>
                <DropdownMenu.Separator className="my-1 h-px bg-rule/12" />
                <DropdownMenu.Item className={ITEM} onSelect={handleSignOut}>
                  <LogOut className="h-4 w-4" /> Sign out
                </DropdownMenu.Item>
              </>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} />
    </>
  )
}

/** Avatar from the provider, or a riso initial block when there isn't one. */
function Avatar({ user }) {
  const url = user.user_metadata?.avatar_url
  if (url) return <img src={url} alt="" className="h-full w-full object-cover" />
  const initial = (user.email ?? '?').charAt(0).toUpperCase()
  return (
    <span className="tabular grid h-full w-full place-items-center bg-riso text-[13px] font-bold text-riso-ink">
      {initial}
    </span>
  )
}
```

- [ ] **Step 4: Wire the masthead**

In `src/components/Navbar.jsx`:

1. Add the imports:
```jsx
import { AccountMenu } from './account/AccountMenu.jsx'
import { SyncStamp } from './account/SyncStamp.jsx'
```

2. Replace the count line under the wordmark with the count plus the stamp. `SyncStamp`
   renders its own leading separator and renders nothing at all when signed out, so no
   conditional is needed here:
```jsx
            <span className="tabular mt-1 block text-[9px] uppercase tracking-[0.16em] text-ink-muted">
              {count} {count === 1 ? 'volume' : 'volumes'}
              <SyncStamp />
            </span>
```

3. Delete the existing `DropdownMenu.Root` block (the `…` menu with Export/Import) and the now-unused `DropdownMenu`, `Download`, `Upload` and `MoreHorizontal` imports, replacing the block with:
```jsx
          <AccountMenu fileRef={fileRef} onImportClick={() => fileRef.current?.click()} />
```
Keep the `<input ref={fileRef} type="file" …>` element and `handleImport` where they are — the menu triggers them through the prop.

- [ ] **Step 5: Add the one-time guest nudge**

`LibraryProvider` sits **above** `ToastProvider` in the tree (`main.jsx` mounts the providers,
`ToastProvider` lives inside `App`), so `useToast` is not reachable from here. Call `sonner`
directly instead — it needs no context and writes to the same `<Toaster />`.

In `src/context/LibraryContext.jsx`, add the import:

```jsx
import { toast as sonner } from 'sonner'
```

and extend `addEntry`:

```jsx
  const addEntry = useCallback(
    (media, status) => {
      dispatch({ type: 'ADD', media, status })
      enqueue(media.id)
      // One nudge, ever. Never a wall, never repeated.
      if (!user && !localStorage.getItem('shelf.nudge.seen')) {
        localStorage.setItem('shelf.nudge.seen', '1')
        sonner.info('Saved on this device. Sign in to keep it.')
      }
    },
    [enqueue, user],
  )
```

- [ ] **Step 6: Verify visually in both themes**

Run `npm run dev`. Check:
1. Signed out: the `…` button shows, the menu offers Sign in / Export / Import, and the stamp line shows only the volume count.
2. Open the sign-in dialog in Newsprint and in Ink; both provider rows and the email field read correctly.
3. Signed in: the avatar replaces `…`, and the stamp reads `24 VOLUMES · SYNCED 14:32`.
4. Resize to 390px wide: nothing overflows horizontally.

- [ ] **Step 7: Run the suite and build**

Run: `npm test && npm run build`
Expected: 42 tests PASS, build succeeds.

- [ ] **Step 8: Commit**

```bash
git add src/components/account/ src/components/Navbar.jsx src/context/LibraryContext.jsx
git commit -m "feat(ui): sign-in dialog, account menu and sync stamp"
```

---

## Task 11: End-to-end verification

No new code. This is the pass that proves the feature works; do not skip it, and fix what it surfaces before calling the feature done.

**Files:** none.

- [ ] **Step 1: Providers**

Sign in with Google, sign out, sign in with Discord, sign out, sign in with a magic link.
Expected: three rows in Supabase → Table Editor → `profiles`, one per distinct account.

- [ ] **Step 2: RLS probe**

Run the console snippet from Task 5 Step 8.
Expected: rejected with a `row-level security policy` error. **A success here is a security bug — stop and fix the policy.**

- [ ] **Step 3: Two-device propagation**

Sign in as the same account in a normal window and a private window. Add a title in window A, then click into window B.
Expected: it appears in B within a second of focus.

- [ ] **Step 4: Deletion survives**

In window B, open DevTools → Network → Offline. In window A, remove a title. Bring B back online and focus it.
Expected: the title disappears in B and does not come back on further refreshes.

- [ ] **Step 5: Offline queueing coalesces**

In window A go offline, press `+1` on one title six times, then go back online.
Expected: the stamp reads `OFFLINE · 1 PENDING` while offline, then `SYNCED hh:mm`; Supabase shows the final progress value, reached by one write.

- [ ] **Step 6: Guest merge**

Sign out (clears local). Add three titles as a guest. Sign in to an account that already has titles.
Expected: the merge dialog appears with both counts. Choose Merge; both sets are present afterwards.

- [ ] **Step 7: Expired session keeps data**

While signed in, run `localStorage.removeItem('sb-<ref>-auth-token')` and reload.
Expected: the shelf is still fully visible, the stamp reads `SESSION EXPIRED`, and **no entries are lost**.

- [ ] **Step 8: Reduced motion and keyboard**

Enable `prefers-reduced-motion` in DevTools → Rendering. Tab through the masthead into the account menu and the sign-in dialog.
Expected: focus is always visible as a riso outline, the dialog traps focus, Escape closes it, and no animation plays.

- [ ] **Step 9: Commit the checked-off plan**

```bash
git add docs/superpowers/plans/2026-07-25-supabase-accounts-sync.md
git commit -m "docs: verification pass complete for accounts and sync"
```

---

## Self-review notes

Checked against the spec section by section:

- §3 prerequisites → Task 5 steps 3–5
- §4 schema, triggers, RLS → Task 5 step 2
- §5 local v2 + migration → Task 1
- §6 mapping / merge / outbox / engine → Tasks 2, 3, 4, 8
- §6 two-batch push → Task 4 `splitBatches`, Task 8 `flush`
- §6 `>=` cursor and null-cursor full pull → Task 8 `pull`
- §6 `needsPush` → Task 3, re-enqueued in Task 7 `applyRemoteRows`
- §7 sign-in, reconcile table, sign-out vs. expired → Tasks 6, 9, 10
- §8 stamp, dialogs, menu, guest nudge → Task 10
- §9 backoff, row quarantine → Task 8
- §10 unit tests → Tasks 1–4; manual steps → Task 11
- §11 deferred items are absent from the plan by design

Naming is consistent across tasks: `applyRemoteRows`, `resetLocal`, `splitBatches`, `mergeEntry`, `mergeLibrary`, `remoteFromRow`, `entryToRow`, `rowToEntry`, `tombstoneToRow`, `createOutbox`, `createEngine`, `syncNow`, `schedulePush`.
