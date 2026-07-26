# Accounts & Cross-Device Sync (Supabase) — Design

**Date:** 2026-07-25
**Status:** Approved
**Supersedes:** nothing. Extends `2026-07-20-anime-manga-tracker-design.md`, which specified a
local-only library with no backend.

Shelf gains optional accounts. Browsing and tracking keep working with no account, exactly as
today. Signing in turns the shelf into a synced one: library, progress, scores and notes follow
you across devices. The model is AniList's — look around freely, sign in to keep things.

---

## 1. Decisions

| Question | Decision |
|---|---|
| Is an account required? | No. Guests keep a full local shelf. |
| What does an account add? | Cross-device sync of the shelf. |
| Auth methods | Google OAuth, Discord OAuth, email magic link. |
| Social features (profiles, following) | **Out of scope.** Separate spec, later. |
| Sync model | Push/pull with an outbox, per-entry last-write-wins, tombstones for deletes. |
| Source of truth | Local mirror for reads; the server reconciles across devices. |
| Stats | Stay client-side. The local mirror is complete, so no server aggregation is needed. |
| Realtime | Out of scope for v1. See §11. |

### Why local-first rather than server-only

Server-only would delete two properties the app already has: it works offline, and it works
before you sign up. A tracker is used in ten-second bursts, often on a phone, often on a train.
Making every `+1` wait on a round trip — or fail without signal — is a real regression, and it
is the interaction the whole app is built around.

The cost is a sync engine. That cost is contained: the merge is one pure function, and the
existing reducer already stamps `updatedAt` on every entry mutation, which is most of what
last-write-wins needs.

---

## 2. Out of scope

- Public profiles, shareable shelf URLs, usernames
- Following, activity feeds, notifications
- Server-side stats or aggregation
- Realtime subscriptions
- Account deletion UI (Supabase dashboard covers it for now; the schema's
  `on delete cascade` makes it correct whenever it is added)
- Automated end-to-end tests of the auth flow

---

## 3. Prerequisites (manual, cannot be automated from here)

1. **Supabase project.** Create it; note the project URL and anon key.
2. **`.env.local`** in the repo root:
   ```
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon key>
   ```
   Add `.env.local` to `.gitignore`. The anon key is safe in a client bundle — RLS is what
   protects the data, not key secrecy. The **service role** key must never appear in this repo.
3. **Google:** Cloud Console → OAuth consent screen, then a Web application client.
   Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`.
4. **Discord:** Developer Portal → New Application → OAuth2. Same redirect URI. Scopes
   `identify` and `email`.
5. **Supabase → Authentication → Providers:** enable Google and Discord, paste both client
   IDs/secrets.
6. **Supabase → Authentication → URL Configuration:** Site URL = the deployed origin;
   Additional Redirect URLs must include `http://localhost:5173` for development.
7. **Magic link** works with no setup, but Supabase's built-in SMTP is rate-limited to a handful
   of mails per hour and is explicitly not for production. Beyond personal use, configure custom
   SMTP.

---

## 4. Data model

`media_id` is **`text`, not a numeric type**: AniList ids are numeric but `src/lib/jikan.js`
constructs ids of the form `mal-<id>`. A numeric column would break on the first Jikan-sourced
entry that got pushed.

```sql
-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  avatar_url   text,
  created_at   timestamptz not null default now()
);

-- Created automatically on signup, for every provider.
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

-- --------------------------------------------------------- library_entries
create table public.library_entries (
  user_id           uuid not null references auth.users on delete cascade,
  media_id          text not null,

  -- catalogue metadata, denormalised on purpose (see note below)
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

  -- user-owned state
  status            text not null check (status in ('CURRENT','PLANNING','COMPLETED','PAUSED','DROPPED')),
  progress          int  not null default 0 check (progress >= 0),
  score             int  not null default 0 check (score between 0 and 10),
  notes             text not null default '' check (char_length(notes) <= 5000),

  added_at          timestamptz not null,
  updated_at        timestamptz not null,   -- client clock; decides merges
  deleted_at        timestamptz,            -- tombstone
  server_updated_at timestamptz not null default now(),  -- DB clock; pull cursor only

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
```

**Why catalogue metadata is denormalised.** Titles, covers and genres are stored per entry
rather than in a shared `media` table. The shelf then renders completely from one query, with no
join and no AniList call, and it survives a title being removed or renamed upstream. The cost is
duplication across users, which for a personal-scale app is irrelevant.

**Why two timestamps.** `updated_at` is the *logical* clock: it comes from the client and decides
which version of an entry wins a merge. It cannot also drive the pull cursor — a device with a
slow clock would write rows dated in the past, and other devices would never pull them.
`server_updated_at` is stamped by Postgres, is monotonic within the database, and is used for
nothing except "what changed since I last looked".

### Row Level Security

```sql
alter table public.profiles        enable row level security;
alter table public.library_entries enable row level security;

create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "own entries" on public.library_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

`with check` is not optional. `using` alone filters what you can *read and update*; without
`with check`, a client can **insert** rows carrying someone else's `user_id`. This is the most
common Supabase RLS mistake and it must be verified explicitly (see §10).

### Tombstone retention

Tombstones accumulate. They are needed only until every device has seen them. A scheduled
`delete from library_entries where deleted_at < now() - interval '90 days'` handles it. Not
required for v1 correctness; noted so it is not forgotten.

---

## 5. Local storage format v2

Today `REMOVE` deletes an entry outright. With sync that is a bug: an entry deleted offline on
one device is resurrected by the next pull from another. Local storage therefore grows
tombstones and a cursor.

```js
// v2
{
  version: 2,
  entries:    { [mediaId]: Entry },
  tombstones: { [mediaId]: deletedAtMs },  // timestamp only — see the push rule in §6
  cursor:     null | string,   // last server_updated_at seen, ISO
  userId:     null | string    // whose mirror this is; see §8
}
```

**Migration v1 → v2** is additive: keep `entries`, add empty `tombstones`, `cursor: null`,
`userId: null`. `migrate()` in `storage.js` already normalises unknown shapes, so a corrupt or
older blob still boots into an empty library.

Export/import keep working. Imported backups may be v1 or v2; the importer runs them through
`migrate()`. An import is treated as a local mutation, so on a signed-in device the imported
entries flow into the outbox and upload like anything else.

---

## 6. Sync engine

```
src/lib/sync/
  mapping.js   Entry ⇄ DB row (camelCase ⇄ snake_case), both directions
  merge.js     pure merge; the only place with real logic density
  outbox.js    the set of media ids with unpushed local changes
  engine.js    orchestration: triggers, push, pull, backoff, state
```

### State

`idle | syncing | offline | error`. Exposed through `AuthContext` for the masthead stamp.

### Triggers

| Event | Action |
|---|---|
| Sign-in succeeds | full reconcile (§7) |
| App mount, already signed in | pull |
| `window` focus | pull, at most once per 30 s |
| `online` event | pull, then flush outbox |
| Any local mutation | flush outbox, debounced 1.5 s |

### Push

The outbox holds **media ids, not mutations**. Pressing `+1` five times enqueues one id, and the
flush sends the final state once. This makes pushes idempotent, so retrying after a dropped
connection can never double-count.

Flush, in two batches, because live entries and deletions cannot travel the same way:

1. Snapshot the current id set; if empty, stop.
2. **Live entries** — ids that still exist in `entries`: map to full rows and
   `upsert(rows, { onConflict: 'user_id,media_id' })` in chunks of 200.
3. **Tombstoned ids** — ids that exist only in `tombstones`: send as an
   `update({ deleted_at, updated_at }).eq('media_id', id)` per chunk, **not** an upsert.
   A tombstone only records a timestamp; the entry's `title`, `type`, `status` and other
   `not null` columns are gone locally, so there is nothing to upsert with. If the row never
   reached the server (added and deleted while offline), the update matches zero rows — which
   is exactly right: there is nothing to tombstone.
4. On success remove **exactly the snapshotted ids**. Ids enqueued while the request was in
   flight stay, and are picked up by the next flush.
5. On failure keep everything and back off (§9).

### Pull

```
select * from library_entries
[where server_updated_at >= cursor]     -- omitted entirely when cursor is null
order by server_updated_at asc
limit 500
```

RLS already scopes the query to the current user; the client does not filter on `user_id`
itself. A `null` cursor — a fresh device, or the first sync after sign-in — means no filter at
all, i.e. a full download.

Paginate until a short page. The new cursor is the highest `server_updated_at` seen.

The cursor comparison is `>=`, not `>`. Re-processing a row is harmless because the merge is
idempotent; *skipping* a row because two writes shared a timestamp would desynchronise the
devices permanently. The asymmetry of those two failure modes decides the operator.

### Merge

Pure, synchronous, no I/O — this is the unit under test.

```js
mergeEntry(local, remote) → { entry | null, needsPush: boolean }
```

| Case | Result |
|---|---|
| no remote | keep local |
| remote is a tombstone, and `remote.updatedAt >= local.updatedAt` (or no local) | delete locally, record tombstone |
| remote is a tombstone but local is strictly newer | keep local, `needsPush` — it was re-added or edited after the delete |
| no local | take remote |
| `remote.updatedAt > local.updatedAt` | take remote |
| `local.updatedAt > remote.updatedAt` | keep local, **`needsPush`** |
| equal, and the local side is a tombstone | stay deleted, **`needsPush`** |
| equal otherwise | keep local, no push (deterministic tie-break) |

**Ties resolve to "deleted" in both directions.** A remote tombstone beats an equally-timed local
edit, and a local tombstone beats an equally-timed remote edit. The rule has to be symmetric: if
only one direction honoured it, the outcome of a same-millisecond race would depend on which
device happened to pull first. Deleted is the recoverable side of that coin — the entry can
always be re-added, whereas a resurrected entry looks like the app ignoring a deliberate action.

**`needsPush` is load-bearing.** When local wins a merge, the server still holds the older row.
If that entry is not re-enqueued, the two devices disagree forever and nothing ever repairs it.

Progress is *not* merged with `max()`. Taking the higher chapter count would look clever and
would silently defeat a deliberate correction downward, which is a real thing people do after
mis-tapping `+1`. Last-write-wins is predictable; that matters more here than being occasionally
smarter.

---

## 7. Auth flows

### Sign-in

`AuthContext` wraps `LibraryProvider` and owns: `user`, `session`, `status`,
`signInWithProvider('google' | 'discord')`, `signInWithMagicLink(email)`, `signOut()`.

OAuth uses `supabase.auth.signInWithOAuth({ provider, options: { redirectTo } })` — a full
redirect, not a popup, so it behaves on mobile. `supabase.auth.onAuthStateChange` is the single
place the app learns about session changes, including the redirect coming back and silent token
refreshes.

### First reconcile after sign-in

| Local shelf | Account shelf | Behaviour |
|---|---|---|
| empty | anything | pull; no dialog |
| has entries | empty | push everything; no dialog; toast `24 volumes moved into your account` |
| has entries | has entries | **merge dialog** |

The merge dialog offers exactly two outcomes:

- **Merge** (preselected) — run the standard merge in both directions. Nothing is lost; entries
  present on both sides resolve by `updatedAt`.
- **Keep only the account** — discard the local guest entries and pull.

It also offers a link to download the local shelf as a backup first, reusing the existing
`exportLibrary`. "Keep only local" is deliberately **not** offered: it would silently overwrite a
populated account, which is unrecoverable.

### Sign-out vs. expired session

These must behave differently, and conflating them destroys data.

- **Explicit sign-out** clears the local mirror, tombstones, cursor and outbox. Otherwise one
  person's shelf is sitting on a shared machine for the next person. If the outbox is non-empty,
  ask first: `3 changes haven't been uploaded. Sync now, or sign out anyway?`
- **Expired or failed session** clears **nothing**. The mirror and outbox stay; the app shows
  `Session expired — sign in again to resume syncing` and keeps working locally. A transient
  network failure during a token refresh must never cost data.

`userId` in local storage guards the boundary: if a mirror belongs to a different user than the
one signing in, it is discarded rather than merged.

---

## 8. Interface

The design language is the established Tankōbon / Riso system: paper, two inks, hairline rules,
square corners, numbers in Space Mono. Nothing here introduces a new visual idea; the account
surfaces are printed matter like everything else.

**The signature is the library-card stamp.** The masthead already sets a mono line under the
wordmark (`24 VOLUMES`). Signed in, that line carries the sync state — the same way the card in
the back of a library book records when it was last stamped. No badge, no spinner ring.

```
SHELF                    SHELF
24 VOLUMES       →       24 VOLUMES · SYNCED 14:32
```

States: `SYNCED 14:32` · `SYNCING…` · `OFFLINE · 3 PENDING` · `SYNC FAILED` (riso, click to
retry).

Surfaces:

| Component | Notes |
|---|---|
| `SignInDialog` | Radix Dialog on a printed plate. Headline in Archivo Expanded. Three rows: Google, Discord, magic link (email field reveals inline on select). |
| `AccountMenu` | Extends the existing `…` dropdown in the masthead. Signed out: `Sign in`. Signed in: email, sync state, `Sync now`, `Export backup`, `Sign out`. |
| `SyncStamp` | The mono line described above. |
| `MergeDialog` | Printed sheet, both counts stated plainly, two choices plus the backup link. |
| Guest nudge | **One** toast, the first time a guest adds a title: `Saved on this device. Sign in to keep it.` Never repeated, never blocking. |

**Deliberate deviation:** provider marks are set monochrome in ink, not in brand colours.
Google's brand guidelines prefer their coloured mark. Colour here would break the two-ink system
the whole app is built on, and this is a personal project rather than a commercial integration.
Recorded so the choice is visible rather than accidental.

---

## 9. Error handling

| Failure | Behaviour |
|---|---|
| Supabase unreachable / offline | state `offline`; keep working locally; retry with backoff 2 s → 4 → 8 → 16 → 32 → 60 s cap |
| Token refresh fails | treat as expired session (§7) — never clears local data |
| 401/403 from RLS | same as expired session; do not retry in a loop |
| One row rejected 3× (constraint violation) | drop that id from the outbox, log it, surface one toast; it must not block the rest of the queue |
| Pull page fails midway | keep the old cursor, retry the whole pass; partial application is fine because merges are idempotent |
| localStorage quota exceeded | already swallowed and logged by `storage.js`; surface one toast so it isn't silent |

---

## 10. Testing

The project has no test runner. **Vitest** is added, with tests limited to the pure layers —
which are exactly the ones where a bug silently eats data rather than throwing.

`src/lib/sync/merge.test.js`
- no remote; no local; remote newer; local newer; exact tie
- tombstone newer than local → deleted
- tombstone older than local → local survives and sets `needsPush`
- tombstone with no local entry at all
- `needsPush` is set on every local-wins branch, and only there

`src/lib/sync/mapping.test.js`
- round-trip Entry → row → Entry for a numeric AniList id
- round-trip for a `mal-…` id (guards the `text` primary key decision)
- entry with every nullable field null; empty `genres`

`src/lib/sync/outbox.test.js`
- repeated enqueue of one id coalesces
- ids added during an in-flight flush survive the drain
- drain removes exactly the snapshotted set
- an id split correctly into the upsert batch vs. the tombstone batch depending on whether it
  still exists in `entries` (guards the two-batch push rule in §6)

`src/lib/storage.test.js`
- v1 → v2 migration preserves entries and adds empty tombstones/cursor
- corrupt JSON and unknown shapes boot to an empty library

**Manual verification steps** (in the implementation plan, not automated):
1. Sign in with each provider; confirm a `profiles` row appears.
2. **RLS probe:** with a signed-in session, attempt to `insert` a row carrying a different
   `user_id` and confirm it is rejected. This is the check that proves `with check` is present.
3. Two browsers, same account: add on A, focus B, confirm it appears.
4. Delete on A while B is offline; bring B online; confirm it does not come back.
5. Airplane mode: make several changes, reconnect, confirm one coalesced push.
6. Guest shelf + populated account → merge dialog appears and both paths behave.

---

## 11. Deferred

- **Realtime.** ~30 lines: subscribe to `postgres_changes` on the user's own rows and feed them
  into the same merge. Deferred because without it the worst case is waiting until tab focus,
  which is acceptable for a personal tracker, and because the merge must be proven first.
- **Tombstone purge** (§4).
- **Account deletion** in-app.
- Public profiles and anything social — separate spec.

---

## 12. Files

**New**
```
src/lib/supabase.js
src/lib/sync/{mapping,merge,outbox,engine}.js
src/context/AuthContext.jsx
src/components/account/{SignInDialog,AccountMenu,SyncStamp,MergeDialog}.jsx
supabase/migrations/0001_accounts_and_entries.sql
```

**Changed**
```
src/lib/storage.js          v2 shape, tombstones, cursor, migration
src/context/LibraryContext.jsx  MERGE_REMOTE + tombstone-aware REMOVE; enqueue on mutation
src/main.jsx                AuthProvider above LibraryProvider
src/components/Navbar.jsx   sync stamp + account menu
package.json                @supabase/supabase-js, vitest
.gitignore                  .env.local
```

---

## 13. Risks

- **Clock skew** is handled for the cursor but not for merges: a device whose clock is an hour
  fast wins every conflict. Accepted — the alternative is a Lamport clock per entry, which is
  disproportionate for one person on two or three devices.
- **The outbox lives in memory plus localStorage.** A tab killed mid-flush retries the whole
  snapshot next launch, which is safe because pushes are idempotent.
- **No test infrastructure exists yet**, so the Vitest setup is itself new work and a place the
  estimate can slip.
