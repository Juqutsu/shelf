# Settings — Design

**Date:** 2026-07-26
**Status:** Implemented — commits `2c23e82..37b749c`. See §12 for deviations and open verification.
**Supersedes:** nothing. Extends `2026-07-25-supabase-accounts-sync-design.md`, which introduced
accounts, the local mirror `shelf.library.v1` and the sync engine. This design deliberately does
not touch any of them.

---

## 1. Decisions

| Decision | Choice |
|---|---|
| Where Settings lives | Its own full-page view, entered from the `…`/avatar menu and ⌘K. **Not** a fifth navbar tab. |
| Do preferences sync? | **No.** Device-local only, `localStorage`. |
| Storage shape | One key `shelf.prefs.v1`, one flat versioned object. |
| Provider | One `PreferencesContext`, which **absorbs and replaces** `ThemeContext`. |
| Controls | Segmented controls and native `<select>` only. Booleans render `[ON][OFF]`. No new switch component. |
| Danger zone | Clear shelf (local **and** server, via tombstones) + reset this device. No account deletion. |

### Why device-local rather than account-synced

Theme belongs to a screen and a time of day, not to a person: dark on the phone at night must not
flip the desktop. Beyond that, syncing preferences would mean a new `profiles` column, a migration,
a push/pull path and a conflict rule — for a payload whose only real cross-device complaint would
have been title language, which is cut for unrelated reasons (§2). `merge.js` stays untouched.

### Why one context that absorbs ThemeContext

`theme` gains a third value, `system`, so `ThemeContext` and the pre-paint script must change
regardless. Keeping a separate `shelf.theme` key would therefore avoid almost no churn while
leaving two preference concepts side by side and forcing the Settings page to read from two
sources. `storage.js` already establishes the house rule — one module owns one localStorage key —
and `prefs.js` follows it.

---

## 2. Out of scope

**Title language (Romaji / English / Native) — cut.** `LibraryContext.jsx:53` flattens
`bestTitle(media.title)` to a single string when an entry is added, and the DB column is
`title text not null`. A language preference could therefore restyle search results and the detail
modal but **not** the shelf itself. Doing it properly means storing all three titles: a schema
migration, a `mapping.js` change, and a backfill that does not exist for already-shelved entries —
squarely inside the sync layer this design avoids. A half-working language switch reads as a bug,
so it ships as nothing rather than as half.

Also out of scope, with reasons:

- **Search result count.** `perPage: 18` is a good number; the setting would be ballast.
- **Default search media type.** The search view already exposes that filter visibly.
- **AniList vs. Jikan preference.** Jikan is a fallback, not a choice. Making it a setting would
  invent a mechanic the app does not have.
- **Account deletion.** Needs a Supabase Edge Function with the `service_role` key plus deployment;
  the anon client may not delete `auth.users`. Its own sub-project.
- **Tombstone retention/pruning.** Real, but a sync concern — see §9.

---

## 3. Data model

New file `src/lib/prefs.js` is the only module that touches `shelf.prefs.v1`.

```js
export const PREFS_KEY = 'shelf.prefs.v1'
const CURRENT_VERSION = 1

export function defaultPrefs() {
  return {
    version: CURRENT_VERSION,
    theme: 'system',           // 'light' | 'dark' | 'system'
    reduceMotion: 'system',    // 'system' | 'always'
    coverTilt: true,
    density: 'comfortable',    // 'comfortable' | 'compact'
    defaultView: 'grid',       // 'grid' | 'list'
    rememberFilters: true,
    defaultSort: 'updated',    // a SORT_OPTIONS key
    lastFilters: null,         // { status, typeFilter, genre, sort, view } | null
    completeOnLastUnit: true,
    allowAdult: false,
  }
}
```

`loadPrefs()` never throws. It:

1. reads and parses the key; any failure yields `defaultPrefs()` after a `console.error`;
2. **strips unknown keys** and **fills missing ones from defaults**, so an old or hand-edited blob
   can never put `undefined` into the UI;
3. **migrates legacy `shelf.theme`** once: if `shelf.prefs.v1` is absent and `shelf.theme` holds
   `'light'` or `'dark'`, that value seeds `prefs.theme`, the new blob is written, and the legacy
   key is removed so it is never consulted again.

`savePrefs(prefs)` returns `true`/`false` and swallows quota and serialization errors after logging
— the same contract as `saveLibrary`.

### Why `reduceMotion` is `'system' | 'always'` and not a boolean

"Off" would be a lie. Someone who set *reduce motion* at the OS level must get it here without
saying so twice. The app may only ever reinforce the system choice, never override it. `'system'`
follows `prefers-reduced-motion`; `'always'` forces motion off on top of it.

### Why `lastFilters` lives in the prefs blob

It is state, not a preference. But it is device-local, lossless, and has exactly the same lifetime
as everything else in the blob. A second key would be ceremony without payoff.

---

## 4. Theme and the pre-paint script

`index.html` runs a script before first paint that sets the `dark` class so the page never flashes
white. It runs before React exists, so it must read the preference from raw localStorage itself.

It changes from reading a string to:

1. `JSON.parse(localStorage['shelf.prefs.v1']).theme`, falling back to the legacy `shelf.theme`
   string, then to `'system'`;
2. when the result is `'system'`, consulting `matchMedia('(prefers-color-scheme: dark)')`.

Every step is wrapped so a parse failure degrades to the OS preference rather than throwing before
the app boots.

`PreferencesContext` additionally subscribes to `matchMedia('(prefers-color-scheme: dark)')` while
`theme === 'system'`, so flipping the OS theme with the app open takes effect immediately. The
listener is removed when the user picks an explicit theme.

---

## 5. Interface

### Page

`src/components/settings/SettingsView.jsx` renders under `view === 'settings'` in `App.jsx`.
Its header follows `DiscoverView`: eyebrow, large uppercase headline, screentone band, riso rule.
No new visual language is introduced.

Entry points: a `Settings` item in `AccountMenu`, and a ⌘K palette command. While the view is open
**no navbar tab is marked active** — the riso rule under the tabs disappears rather than pointing
at a tab the user is not on. The masthead stays visible, so returning is always one click.

### Controls

`FilterBar.jsx:7-9` already sets the rule: native `<select>` for plain single choice, custom
controls only where options carry colour. This design extends it — every setting is either a
**segmented control** (the `ViewButton` look: bordered, active cell in riso) or a native
`<select>`. Booleans render as `[ON][OFF]` segments rather than a newly invented switch, so the
page has one idiom instead of two.

### Blocks

| Block | Setting | Acts on |
|---|---|---|
| **Appearance** | Theme · Newsprint / Ink / System | `<html>.dark`, pre-paint script |
| | Density · Comfortable / Compact | `LibraryGrid` column width |
| | Cover tilt · On / Off | `TiltCard.jsx` |
| | Motion · System / Reduced | Framer Motion, app-wide |
| **Shelf** | Start view · Grid / List | `LibraryGrid` initial value |
| | Remember filters · On / Off | `lastFilters` |
| | Default sort | applies only while *Remember filters* is off |
| | Complete on last unit · On / Off | `LibraryContext.jsx:98`, currently unconditional |
| **Search** | Allow adult titles · On / Off | replaces the hardcoded `isAdult: false` |
| **Account & data** | Signed-in state, Sync now, Export, Import, sign in/out | moved here from the `…` menu |
| **Danger zone** | Clear shelf · Reset this device | §6 |

**One rule for the remembered state.** While *Remember filters* is on, `lastFilters` restores
status, type, genre, sort **and** view — so both *Start view* and *Default sort* are visibly
disabled, because the remembered value wins over both. They become live again when it is off.
Two settings that steer the same thing must show their dependency, or turning one and seeing
nothing happen reads as a bug.

The `…` menu keeps Sync now / Export / Sign out as shortcuts and **loses Import** to the Settings
page — a file dialog opened from a dropdown is the fiddlier of the two.

---

## 6. Danger zone

### Clear shelf must not hard-delete

Deleting the Supabase rows outright would leave device B holding the entries locally, and its next
push would restore them. The shelf would be back within minutes.

The correct path is the one `LibraryContext.jsx:81-86` already takes for single deletions:
**write a tombstone for every entry** and push them as `deleted_at`. This needs a new bulk action
`clearShelf()` on the library context rather than `removeEntry` in a loop, so one user intent
causes one dispatch and one localStorage write instead of N of each.

### Reset this device

Calls the existing `resetLocal()`. Signed in, this is not data loss but a re-hydration: the cursor
returns to `null` and the next pull restores the account in full. Signed out, it is permanent. The
dialog copy must distinguish the two cases, or it is wrong in one of them.

### Confirmation

*Clear shelf* requires typing `CLEAR` into a Radix dialog — the app's UI language is English
throughout, so the confirmation word is too. *Reset this device* takes a plain
confirm. Both check `pendingCount > 0` first and say so, exactly as `AccountMenu.jsx:21` does
before sign-out. The `window.confirm` used there does not come along; a native dialog is a foreign
body in a designed page.

---

## 7. Error handling

| Case | Behaviour |
|---|---|
| `shelf.prefs.v1` corrupt | defaults, `console.error`, app boots |
| Write fails (quota) | logged, UI continues from in-memory state, **and a toast** — no silent lie |
| Unknown key in blob | dropped |
| Missing key in blob | filled from defaults, never `undefined` |
| Clear shelf while offline | tombstones queue in the outbox; toast says it will be sent on next sync |
| Clear shelf while signed out | local only, no push path, same UI |
| Clear shelf partially fails | toast the error; tombstones stay in the outbox and retry |

---

## 8. Testing

`npm test` is `vitest run` with jsdom. The project tests pure lib modules only (`storage.test.js`,
`merge.test.js`, `mapping.test.js`, `outbox.test.js`) and has no component tests. Settings is the
wrong place to break that convention.

**New — `src/lib/prefs.test.js`:**

- empty storage → complete defaults
- corrupt JSON blob → defaults, no throw
- legacy `shelf.theme: 'dark'` → migrated into `prefs.theme`, legacy key removed, not read again
- unknown key in blob → dropped
- missing key in an older blob → filled from defaults, no `undefined`
- `savePrefs` with a throwing localStorage → returns `false`

**Added to the existing sync tests** — the assurance that stops device B resurrecting the shelf:

- `clearShelf()` writes a tombstone for **every** entry and leaves `entries` empty
- merging an older server row afterwards lets the tombstone win

**Manual verification** (belongs in the implementation plan, not automated): theme `system` follows
an OS switch with the app open; no white flash on reload in Ink; clear shelf on device A empties
device B after its next pull.

---

## 9. Deferred

- **Tombstone pruning.** After *Clear shelf*, the `tombstones` blob grows to the size of the old
  library and stays. Irrelevant at 12 entries, not at 3000. A retention rule ("drop tombstones
  older than X that are provably pushed") is needed eventually, but it is a sync concern — putting
  it here would turn a settings feature into a sync feature.
- **Account deletion** (§2).
- **Syncing preferences** to the account, should a concrete need appear. The blob is versioned, so
  this stays additive.

---

## 10. Files

**New**

| File | Purpose |
|---|---|
| `src/lib/prefs.js` | sole owner of `shelf.prefs.v1`; load, migrate, save, defaults |
| `src/lib/prefs.test.js` | the above, tested |
| `src/context/PreferencesContext.jsx` | provider + `usePrefs()`; replaces `ThemeContext.jsx` |
| `src/components/settings/SettingsView.jsx` | page shell and block order |
| `src/components/settings/SettingRow.jsx` | label · description · control |
| `src/components/settings/Segmented.jsx` | segmented control, incl. `[ON][OFF]` |
| `src/components/settings/DangerZone.jsx` | destructive actions and their dialogs |

**Changed**

| File | Change |
|---|---|
| `src/context/ThemeContext.jsx` | **deleted**, absorbed by `PreferencesContext` |
| `index.html` | pre-paint script parses JSON and handles `system` |
| `src/main.jsx` | swap `ThemeProvider` for `PreferencesProvider` |
| `src/App.jsx` | `view === 'settings'` branch |
| `src/components/Navbar.jsx` | theme toggle reads the new context; no active tab in settings |
| `src/components/account/AccountMenu.jsx` | add `Settings`, remove `Import` |
| `src/components/CommandPalette.jsx` | `Settings` command |
| `src/components/library/LibraryGrid.jsx` | honour `defaultView`, `density`, `rememberFilters`, `defaultSort` |
| `src/components/ui/TiltCard.jsx` | honour `coverTilt` and `reduceMotion` |
| `src/context/LibraryContext.jsx` | `completeOnLastUnit` condition; new `clearShelf()` bulk action |
| `src/lib/anilist.js` | `isAdult` becomes a parameter |
| `src/lib/jikan.js` | matching `sfw` parameter |

---

## 11. Risks

**The pre-paint script is load-bearing and untested.** It runs outside React and outside vitest.
A parse bug there is a white flash on every load in Ink mode, or worse a thrown error before the
app mounts. Every step is individually guarded, and the manual check is explicit in §8.

**`clearShelf()` is the only genuinely new destructive code path.** `resetLocal()` already exists
and was exercised in the 2026-07-26 end-to-end run; the bulk deletion was not. It is the part that
gets tests.

**Absorbing `ThemeContext` touches every consumer at once.** The change is mechanical
(`useTheme()` → `usePrefs()`), but it is broad. It should land as its own step, before any settings
UI exists, so a regression there is unambiguous.

---

## 12. As built — deviations and open verification

Recorded after implementation. The design above stands as written except where noted here.

### Deviations from the design

**§6 needed a change the design did not foresee.** *Reset this device* was specified as simply calling the
existing `resetLocal()`. That turned out to be wrong while signed in: `resetLocal` dispatches `RESET_LOCAL`,
which returns `emptyLibrary()` and therefore sets `userId: null`, and nothing afterwards repairs it — the
reconcile effect's dependencies never change. The sync engine then repopulates `entries` from a `cursor:
null` pull, leaving a mirror that has entries but no owner. On the next reload or Supabase token refresh
(roughly hourly) both reconcile guards fall through and a merge dialog appears out of nowhere. The fix is
`resetDevice()` on the library context, which pairs `resetLocal()` with `setUserId(user.id)` when signed in
— the same pairing the "somebody else's mirror" branch already used. `resetLocal` keeps its original
sign-out-only contract.

**The sync engine needed batching.** §6 argued for a bulk `clearShelf()` so one user intent costs one
dispatch and one localStorage write. It did not look past the client: the engine pushed tombstones one
`UPDATE` per id in a serial loop, which was fine when single deletions were the only source. Clearing a
300-entry shelf would have meant ~300 serial requests with `syncNow` inert throughout, and a single failure
would have thrown before the outbox drained — restarting the whole loop. Tombstones are now pushed in
batches, with a per-id replay on batch rejection so `quarantine()` keeps its precision.

**§5's Account & data block lists "sign in/out"; the page has neither button.** Guests get a line pointing
at the account menu, and sign-out stayed in the `…` menu — which the same section also specifies. The block
table was simply looser than the surrounding prose. Left as built.

**Title language stayed cut**, as §2 decided. No part of it was implemented.

### Signed-in verification — done 2026-07-26, live against the real project

All five checks were run end to end against the production Supabase project on the `test@shelf.local`
account, with a rebuilt device-B harness talking to PostgREST directly over `fetch`. Results:

| # | Check | Result |
|---|---|---|
| 1 | live `clearShelf()` pushes `deleted_at` | **Pass** — all five live rows tombstoned with one shared timestamp; the outbox drained to empty |
| 2 | a second device sees the deletion | **Pass** — device B read all six rows carrying `deleted_at` |
| 3 | a stale resurrection does not win | **Pass** — device B set `deleted_at: null` with a day-old `updated_at`; device A kept its tombstone **and re-pushed the deletion**, `server_updated_at` advancing to prove the write |
| 4 | reset-while-signed-in re-hydrates | **Failed, then fixed** — see below |
| 5 | signed-in copy of the Account row | **Pass** — "Signed in as …", Sync now, and both danger-zone descriptions rendered their signed-in variants |

**Check 4 found a real defect.** The `userId` re-stamp worked and no spurious merge dialog appeared, so
commit `26a7181` did its job. But the shelf stayed empty: nothing asked the engine to pull, which only
syncs on mount, focus, online, or an explicit call. The dialog's promise that "your account restores it"
was only honoured after a reload — the user saw an empty shelf and a masthead reading "0 titles", which
reads as data loss. Fixed in `01c4dc9`: `resetDevice` bumps a nonce that an effect turns into a
`syncNow()`. It cannot call `syncNow()` directly, because the engine reads its cursor from `stateRef`,
which only catches up in an effect — a synchronous call would pull with the pre-reset cursor and fetch
nothing. Verified by sampling the entry count every 150 ms after confirming: `0,2,2,2,…`, so the shelf
empties and refills without a reload.

The automated verification injected a session obtained through a password grant, because the sign-in
dialog offers only Google, Discord and a magic link — so it covered everything signed-in behaviour
depends on, but not the act of signing in itself.

**Signing in was then confirmed manually by the owner on 2026-07-26: Google and Discord both complete
the round-trip.** A first Discord attempt appeared to fail only because the dev server was not running,
so the callback — which did carry a valid token in the URL hash — had nothing to land on. Nothing in the
app distinguishes the two providers: `signInWithProvider` passes the provider string straight through
with identical options.

Still not exercised: the **magic-link** flow.

### Pre-existing issues found while building this, deliberately not fixed here

- `border-rule/12`, `bg-rule/12`, `/18`, `/22` appear in `AccountMenu`, `EntryModal`, `ListRow`,
  `DetailModal`, `SearchBar`, `HeroResult` and `StatusMenu`. Tailwind 3.4's opacity modifiers step by 5, so
  none of these emit any CSS and every one silently falls back to Preflight's grey. This design fixed only
  its own instance, in `SettingRow`.
- The engine's tombstone path lacks the defensive `try/catch` its upsert path has, so a corrupt (`NaN`)
  timestamp throws a `RangeError` that stalls every later flush under backoff.
- `quarantine()` runs before the offline check, so offline attempts charge against an id's retry budget.
- `src/lib/sync/engine.js` has no test file of its own; the batching fix is covered through its pure helper.
