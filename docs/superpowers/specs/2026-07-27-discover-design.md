# Discover as an issue — Design

**Date:** 2026-07-27
**Status:** Approved
**Supersedes:** nothing. Extends the Discover section of `2026-07-20-anime-manga-tracker-design.md`.

---

## 1. The problem, accurately stated

Discover is a heading and a search field. `DiscoverView` lives inline at the bottom of
`src/App.jsx` and renders a masthead plus `SearchBar`. Until the user types, the page shows
nothing at all.

That is a real gap rather than a cosmetic one. Shelf's whole reason to exist next to AniList is
that it knows the user's shelf. Discover is the only screen where that knowledge could answer a
question AniList cannot — *what is new for me* — and today it answers nothing. A user who wants
to know whether the title they finished in February has a sequel has to remember to go and look
for it by name.

Three narrower gaps fall out of the same hole:

- **Nothing arrives.** New seasons start, sequels begin serialising, and the app never mentions
  it. The shelf is a record of the past only.
- **No entry point without a name.** Discovery requires already knowing what to type. There is no
  way in for "show me something."
- **The signature is unused here.** The obi band and the tilted cover are the loudest thing the
  design system has, and Discover — the page with the most room and the least content — uses
  neither.

---

## 2. Decisions

| Question | Decision |
|---|---|
| What goes on the page? | Four strands: sequels to the user's own titles, trending now, the anime season grid, and recommendations from one shelf title. |
| Layout? | Editorial. One lead story at the top (tilted cover + obi carrying the *reason*), then trending as a numbered rank, the season as a grid, recommendations as a row. Different shapes because the strands are different things. |
| What if there is no sequel to lead with? | A fixed fallback chain: sequel → recommendation → trending #1 → no lead at all. The obi always states which rung it came from. |
| Rails (option A) or filters (option C)? | Neither, for now. Rails weigh every strand the same and bury the one finding that is actually personal. Filters solve deliberate browsing, which is a different problem and gets its own spec. |
| Where does Discover data live? | `localStorage`, cached with a per-strand expiry, drawn stale-first and refreshed in the background. |
| Does Discover get its own request path to AniList? | No. It goes through the existing rate-limit queue in `src/lib/anilist.js`, which is exported for the purpose. |
| Which relation types count as a sequel? | `SEQUEL` and `ADAPTATION`, and only when the related title is `RELEASING` or `NOT_YET_RELEASED`. |
| Does the navbar get an unread count? | No. Out of scope — see §9. |

---

## 3. Architecture

`DiscoverView` moves out of `src/App.jsx` into its own directory. `App.jsx` already carries two
components; this makes it smaller.

```
src/components/discover/
  DiscoverView.jsx     the page — composes, fetches nothing itself
  LeadStory.jsx        the lead: tilted cover, obi, reason, actions
  TrendingRank.jsx     the numbered rank
  SeasonGrid.jsx       the season grid
  RecoRow.jsx          "Because you're reading X"
  useDiscover.js       one hook, four strands, each with its own state
  leadStory.js         pure — picks the lead from the three lists
  season.js            pure — a date becomes a season and a year
src/lib/
  discover.js          the four AniList queries
  discoverCache.js     localStorage with per-strand expiry
```

Each unit has one job and can be read without the others: `season.js` and `leadStory.js` are pure
functions over plain data, `discoverCache.js` touches storage and nothing else, `discover.js`
touches the network and nothing else, and the components render what `useDiscover` hands them.
`DiscoverView` composes and never fetches.

### The one change to existing code

`src/lib/anilist.js` currently keeps `enqueue` module-private. It is exported as:

```js
export function gql(query, variables, signal) { … }   // renamed enqueue, same body
```

`discover.js` calls only `gql`. This is not a matter of taste: the queue is what enforces the
700 ms spacing and the shared 429 backoff. A second request path would defeat both and get the
app rate-limited under exactly the load Discover adds.

---

## 4. Data flow and cache

The app's existing promise is that the shelf renders with zero network calls. Discover must not
break it, so the cache is part of the design rather than an optimisation.

**Stale-while-revalidate.** On open, paint from `localStorage` immediately. Then, per strand, if
the cached copy is older than its expiry, refetch in the background and swap it in. Content the
user already has never shows a loading state.

Key: `shelf.discover.v1`

```js
{
  version: 1,
  trending: { fetchedAt, media: [] },
  season:   { fetchedAt, key: 'SUMMER-2026', media: [] },
  reco:     { fetchedAt, seedId, seedTitle, media: [] },
  sequels:  { fetchedAt, shelfHash, items: [{ media, fromId, fromTitle, relationType }] },
  dismissed: []           // ids the user has waved off as a lead
}
```

| Strand | Expires after | Also invalid when |
|---|---|---|
| `trending` | 6 h | — |
| `season` | 24 h | the computed season key changes |
| `reco` | 24 h | `seedId` is no longer on the shelf |
| `sequels` | 24 h | `shelfHash` changes |

`shelfHash` is a small hash over the sorted ids of the shelf entries that feed the sequel query.
Length alone is not enough — removing one title and adding another leaves it unchanged.

A corrupt or unparseable cache is treated as absent, never as an error. The same rule
`src/lib/storage.js` already follows.

### The four queries

1. **Trending** — `Page(perPage: 20) { media(sort: TRENDING_DESC) }`. Honours the existing
   `allowAdult` preference the same way search does: the argument is *omitted*, not set to null.
2. **Season** — `Page(perPage: 24) { media(season:, seasonYear:, type: ANIME, sort: POPULARITY_DESC) }`.
3. **Recommendations** — `Media(id:) { recommendations(sort: RATING_DESC, perPage: 12) }`. The
   seed is the most recently updated `CURRENT` entry, so it rotates as the user reads and stays
   deterministic, which is what makes it cacheable.
4. **Sequels** — `Page(perPage: 50) { media(id_in: [...]) { relations { edges { relationType node } } } }`.

Query 4 is the one that would be ruinous done naively: one request per shelf title at 700 ms
spacing is over a minute for a hundred titles. Batching by `id_in` at `perPage: 50` makes it
`ceil(n / 50)` requests — two for a hundred titles, once a day.

Its input is narrowed twice:

- **Which entries are asked about:** only `CURRENT`, `COMPLETED` and `PAUSED`. A sequel to
  something merely planned, or to something dropped, is not a finding.
- **Which edges survive:** `relationType` in `SEQUEL` or `ADAPTATION`, **and** the related title's
  status is `RELEASING` or `NOT_YET_RELEASED`, **and** it is not already on the shelf. Without the
  status rule, finishing Berserk reports its 1997 anime as news.

---

## 5. The lead story

`leadStory.js` is a pure function: in go the three candidate lists plus the shelf and the
dismissed ids, out comes one lead or `null`.

| Rung | Condition | Obi reads |
|---|---|---|
| 1 | a sequel not on the shelf and not dismissed | `Sequel · your shelf` |
| 2 | a recommendation not on the shelf and not dismissed | `Because you're reading Vagabond` |
| 3 | a trending title not on the shelf and not dismissed | `Trending #4` |
| 4 | none of the above | no lead; the page opens with trending |

Each rung takes the *first* surviving candidate in its list's own order, so no rung can be
exhausted by a single unavailable title:

- **Rung 1** orders sequels by how recently their source title was updated — that is what the user
  is actually reading now.
- **Rung 2** keeps AniList's `RATING_DESC` order.
- **Rung 3** keeps trending order, so if the top three are already shelved the lead is trending #4
  and the obi says so. The obi always names the true rank, never a decorative "#1".

The "not on the shelf" filter makes the lead self-healing: adding the title promotes the next
candidate on the next render, with no bookkeeping. Dismissal (a small ✕ on the lead) covers the
other case — a title the user does not want, which would otherwise sit there for weeks. A
dismissal is permanent: the id stays in `dismissed` until the user clears site data, and it
suppresses the title as a *lead* only. The title still appears in its own section.

Rung 3 is what makes an empty shelf an ordinary case rather than a special one: rungs 1 and 2 find
nothing, rung 3 fires, and the page has a lead. No second code path, no empty-state variant.

### Motion and tilt

The lead's cover tilt follows the existing `coverTilt` preference, exactly as the randomizer's
hero cover does. Entry animations use the `reducedMotion ? 0 : …` form established in
`StatTile.jsx` and `RankBar.jsx` — both duration and stagger delay, since `MotionConfig` alone
does not suppress non-transform animations.

---

## 6. States, failure, and order of arrival

Each strand carries its own state: `idle | loading | ready | error`, plus a `stale` flag when
cached data is being refreshed behind it.

A strand that fails does not take the page down. It collapses to a quiet line with a retry, and
the rest of the page is unaffected. A strand that returns nothing simply does not render its
section.

Order of arrival applies to the **cold** case — first visit, or every strand expired at once. With
a warm cache §4 governs instead and the whole page is painted before any request goes out.

Cold, the order is a deliberate choice rather than an accident of scheduling. **Trending is
requested first**: it is a text rank with no images and lands roughly 0.7 s in. The lead needs two
requests and holds a skeleton until they land. The page therefore always has something on it while
it loads, and that something is real content rather than a spinner.

The existing throttle banner (`onThrottle` in `anilist.js`) already covers the 429 case globally
and needs no Discover-specific treatment.

---

## 7. Scope: two passes

**Pass 1 — the frame.** `DiscoverView` extracted from `App.jsx`, `gql` exported, the cache layer,
trending rank, season grid. Depends on no shelf content, so it is complete and useful on its own.

**Pass 2 — the personal half.** The batched sequel query, recommendations, and the lead with its
fallback chain. This is where the value is and also where all of the risk is. It builds on Pass 1's
cache.

The split is not arbitrary: Pass 1 ships something whole, and Pass 2 needs what Pass 1 builds.

---

## 8. Testing

Following the existing pattern (`prefs.test.js`, `statusRules.test.js`, `storage.test.js`), the
pure units are covered and the network is not.

- `season.js` — every month boundary, including December mapping to the *following* year's winter.
- `leadStory.js` — each rung of the chain, the on-shelf filter, dismissal, the several-sequels
  tie-break, and the empty case returning `null`.
- `discoverCache.js` — expiry per strand, `shelfHash` invalidation, season-key invalidation, a
  dropped seed, and unparseable JSON treated as absent.
- The relation filter — `relationType` and status rules, and the exclusion of shelved titles.

`discover.js` is not tested directly, consistent with `anilist.js` today.

---

## 9. Out of scope

- **Filters and sorting** (type / genre / year / sort). A real gap — there is no way to browse
  "all murim manhwa by score" — but it is deliberate browsing, not arrival, and it gets its own
  spec.
- **A router and deep links.** Discover stays inside the existing `view` state in `App.jsx`.
- **Notifications or a navbar unread count** for new sequels.
- **Genre browsing.**
- **More than one recommendation seed.** One seed, rotating with what is being read.
