# Browse — the catalogue gets its own page

**Date:** 2026-07-28
**Status:** Approved
**Supersedes:** nothing. Extends and re-scopes `2026-07-27-discover-design.md`.
**Mockups:** https://claude.ai/code/artifact/c716ffb4-1e45-445c-b588-fb767ae33049 — five frames, both themes.

---

## 1. The problem, accurately stated

`DiscoverView` currently does two unrelated jobs on one page. It offers a search field — the
answer to *I already know what I want* — and directly beneath it prints a trending rank and a
season grid, which answer *what is the catalogue doing*. Neither is wrong, but together they read
as a page that could not decide what it was for, and the trending rank in particular is the loudest
thing on a page whose headline asks a personal question.

Three consequences follow:

- **Trending is a stub, not a section.** Eight rows of a rank that goes on for hundreds, with no
  way to see the ninth. The strand advertises depth it does not have.
- **There is no browsing.** No genre, no year, no format, no sort. A user who wants "all murim
  manhwa by score" has no route to it, and the previous spec deferred this to a future document
  that is this one.
- **Find never got its own half.** The personal strands — sequels to shelved titles,
  recommendations, the lead story — were Pass 2 of the previous spec and were never built. Find
  has been standing in for a browse page it was not designed to be.

## 2. Decisions

| Question | Decision |
|---|---|
| Where does the catalogue live? | A fifth navbar tab, **Browse**. Find keeps search and, from Pass 3, the personal strands. No content appears on both pages. |
| How is media type split? | Two sub-tabs, **Anime** and **Manga**, each with its own five sections. AniList's own model, and it stops "Popular this season" appearing where seasons do not exist. |
| What does "View all" do? | Opens a third level: a full list page with a cover grid, filters and *Load more*. |
| Do filters go on Browse? | No. Browse stays a curated overview. Filters live on the list page, where deliberate browsing happens. |
| How is navigation held? | A hand-written hash router, ~50 lines, no new dependency. Browser back, reload and shareable links all work. |
| How is rank printed? | On the **obi** — a band across the foot of the cover carrying rank and format. Ranked sections only. |
| How many requests does Browse cost? | One per sub-tab. Five aliased `Page` fields in a single GraphQL document. |
| Is the list page cached? | No. Filters × sort × page is unbounded and does not belong in `localStorage`. |
| When does Find lose trending and the season? | In Pass 3, the same pass that replaces them. Never before. |

---

## 3. The visual decision: the rank belongs on the obi

AniList sets the rank as a coloured number beside the title. Shelf already owns a better instrument
for it. The obi is a printed paper band wrapped around the foot of a volume; it is the app's
established device for *saying something about* a cover without touching the artwork.

The rank goes there: number left, format right, Riso pink field, `riso-ink` type, Space Mono,
22 px tall, flush to the bottom edge of the cover.

**Only ranked sections get an obi.** Trending and Top 100 are sequences and the number is
information. Season, Upcoming, All-time popular, Popular manhwa and Popular manhua are *sets* —
numbering them would be decoration, and the app's own `SectionHead` comment already states that
sections are never numbered because none of them are sequences. This is the one exception, and it
earns it.

A second mark, in federal blue, sits at the top-right corner of any cover already on the shelf: the
same bookmark glyph as the wordmark, 13 × 20 px. It is the one thing on the page AniList cannot
print, so it gets the second ink.

**Where the plain rank survives:** the Top 100 *list page* keeps the typographic rank
(`TrendingRank`'s existing treatment — mono number, title, score) rather than a cover grid. One
hundred rows of covers is one hundred images and no hierarchy; one hundred rows of type is a
chart. Two treatments, each where it carries.

---

## 4. The sections

Each sub-tab has exactly five sections. `sections.js` is a pure registry — no component reads a
query, and no query is written twice.

### Anime

| key | label | sort | fixed arguments |
|---|---|---|---|
| `trending` | Trending now | `TRENDING_DESC` | `type: ANIME` |
| `season` | Popular this season | `POPULARITY_DESC` | `type: ANIME`, `season`, `seasonYear` |
| `upcoming` | Upcoming next season | `POPULARITY_DESC` | `type: ANIME`, next `season`, next `seasonYear` |
| `popular` | All time popular | `POPULARITY_DESC` | `type: ANIME` |
| `top` | Top 100 anime | `SCORE_DESC` | `type: ANIME` |

### Manga

| key | label | sort | fixed arguments |
|---|---|---|---|
| `trending` | Trending now | `TRENDING_DESC` | `type: MANGA` |
| `manhwa` | Popular manhwa | `POPULARITY_DESC` | `type: MANGA`, `countryOfOrigin: KR` |
| `manhua` | Popular manhua | `POPULARITY_DESC` | `type: MANGA`, `countryOfOrigin: CN` |
| `popular` | All time popular | `POPULARITY_DESC` | `type: MANGA` |
| `top` | Top 100 manga | `SCORE_DESC` | `type: MANGA` |

Two flags carry the treatment, and only these two sections differ from the default:

| flag | true for | effect |
|---|---|---|
| `ranked` | `trending`, `top` | the obi band prints, on Browse and on the list page |
| `listLayout: 'rank'` | `top` | the *list page* sets the typographic rank instead of a cover grid (§3). Everything else, `trending` included, uses the grid. |

AniList has no season for manga, so the two season sections are replaced by the two origins the
app's own eyebrow already names: manhwa and manhua. Every section on both tabs returns real
results; none is an empty shell.

`season.js` gains `nextSeason(date)` beside the existing `currentSeason(date)` — pure, injectable
date, tested at every boundary including autumn rolling into the *following* year's winter.

---

## 5. One request per tab

Five sections fetched separately would be five passes through the 700 ms queue in `anilist.js` —
3.5 s before the page is complete, cold. GraphQL aliases collapse that to one document:

```graphql
query Browse($season: MediaSeason, $seasonYear: Int, $next: MediaSeason, $nextYear: Int) {
  trending: Page(perPage: 6) { media(sort: TRENDING_DESC, type: ANIME, isAdult: false) { ...f } }
  season:   Page(perPage: 6) { media(sort: POPULARITY_DESC, type: ANIME, season: $season, seasonYear: $seasonYear, isAdult: false) { ...f } }
  upcoming: Page(perPage: 6) { media(sort: POPULARITY_DESC, type: ANIME, season: $next, seasonYear: $nextYear, isAdult: false) { ...f } }
  popular:  Page(perPage: 6) { media(sort: POPULARITY_DESC, type: ANIME, isAdult: false) { ...f } }
  top:      Page(perPage: 6) { media(sort: SCORE_DESC, type: ANIME, isAdult: false) { ...f } }
}
```

`...f` is `MEDIA_FIELDS`, already exported from `anilist.js`. The document is **generated from the
registry**, so adding a section is a registry entry rather than a query edit.

The adult rule is the one `discover.js` already establishes and must not be re-derived: the
argument is *omitted* when adult content is allowed, and written as `isAdult: false` when it is
not. An explicitly-null `isAdult` matches nothing, and `isAdult: true` returns *only* adult titles.

The call goes through `gql`, the app's single rate-limited queue. No second request path exists.

### Cache

Key `shelf.browse.v1`, one entry per sub-tab:

```js
{
  version: 1,
  anime: { fetchedAt, adult, seasonKey: 'SUMMER-2026', sections: { trending: [], season: [], … } },
  manga: { fetchedAt, adult, sections: { trending: [], manhwa: [], … } },
}
```

| Condition | Effect |
|---|---|
| older than 6 h | refetch in the background, keep painting the old copy |
| `adult` differs from the current preference | **not stale — wrong.** Do not paint. Refetch from a loading state. |
| `seasonKey` differs (anime only) | not usable; refetch |
| unparseable, or a different `version` | treated as absent, never as an error |

Six hours for the whole tab, not per section: refetching all five now costs one request, so
per-section expiry would buy nothing and cost a schedule.

The adult rule is stated as its own row because it was the defect found in review of
`useDiscover.js` — a stale-fallback path painted cached media without re-checking the flag, which
leaks adult covers past the toggle for as long as the refetch takes. `browseCache.js` must gate
both the fresh check *and* the stale fallback on it.

`browseCache.js` is a separate module from `discoverCache.js`. One cache module per page, each
owning one key. They share a shape, not code.

**The list page is not cached.** Filters × sort × page is unbounded; storing it would fill
`localStorage` with results nobody returns to. Its pages live in component state and are discarded
on navigation back to Browse.

---

## 6. Routing

`route.js` is pure: a hash string in, `{ name, params, query }` out, and the same in reverse.
`useRoute()` subscribes to `hashchange` and is the only place that touches `window.location`.

```
#/                                            shelf
#/find                                        find
#/browse/anime            #/browse/manga      browse
#/list/anime/trending?genre=Action&year=2026  list
#/pick   #/stats   #/settings
```

`App.jsx` derives `view` from the route rather than holding it: `setView(x)` becomes
`navigate('#/x')`, and `AnimatePresence` keys on `route.name` so the existing fade survives
untouched. The other four tabs change only in how their click handler is written.

An unknown hash resolves to the shelf, the same way a corrupt cache resolves to an empty one.

The list page's filters live in the query string. That is what makes them survive a reload and a
back button, and it is why filters were put on the list page rather than on Browse — Browse has
nothing to serialise.

---

## 7. The list page

One component serves all ten sections. They differ only in `sort` and fixed arguments, both of
which the registry already holds.

```
← Browse
TRENDING NOW                        ← page masthead, screentone band, riso rule
Anime · sorted by trending
[ Genre: Action ✕ ] [ Year ▾ ] [ Format ▾ ] [ Status ▾ ]      Clear filters
────────────────────────────────────────────────────────────
6-column cover grid, obi rank when the section is ranked
[ Load more ]      12 of 500 · page 1
```

Top 100 is the one section that lays out differently here — `listLayout: 'rank'` from the registry
(§4) swaps the grid for the typographic rank, for the reason given in §3. The masthead, filters and
*Load more* are identical either way; only the body between them changes.

- **Filters:** genre, year, format, airing status. Values come from `genres.js` as static lists.
  AniList's genre set is stable and small; fetching `GenreCollection` would spend a request on
  something that changes once a year.
- **Load more:** `pageInfo { hasNextPage currentPage total }` on the same `Page` field. New pages
  append. Changing any filter resets to page 1 and clears the accumulator.
- **Rank continues across pages** when the section is ranked — it belongs to the sort, not to the
  page, so item 7 on page 2 is #19, not #7.
- **Empty result** is a section state, not an error: a line saying which filter is responsible and
  a button that clears it.

---

## 8. Files

```
src/lib/route.js                 pure — hash ↔ { name, params, query }
src/lib/browse.js                the aliased overview query + the paged list query
src/lib/browseCache.js           shelf.browse.v1, per-tab expiry and identity checks
src/lib/genres.js                genre / format / status option lists, static
src/hooks/useRoute.js            hashchange subscription

src/components/browse/
  BrowseView.jsx                 page: masthead, sub-tabs, five sections
  BrowseSection.jsx              section head + row, own loading / error / empty state
  VolumeCard.jsx                 one cover: art, obi rank, shelf bookmark, title, score
  ListView.jsx                   the generic list page
  ListFilters.jsx                the four selects + clear
  sections.js                    pure — the section registry
  useBrowse.js                   overview data, one request per tab
  useMediaList.js                list data, page accumulation and filter reset
```

`ListFilters` rather than `FilterBar`: `components/library/FilterBar.jsx` already owns that name
and does a different job.

`VolumeCard` reads `hasEntry` from `LibraryContext` for the bookmark. It is the only component in
this feature that touches the shelf, and it is shared by Browse and the list page — which is what
keeps the two pages looking like one product.

`BrowseView` composes and fetches nothing, the rule `DiscoverView` already follows.

---

## 9. States and failure

Each sub-tab carries one state — `loading | ready | error`, plus `stale` while a refresh is in
flight — because it is one request. A section that comes back empty does not render. A failed
request collapses the page body to a single line with a retry and leaves the masthead and sub-tabs
standing, so the user can switch tabs out of a failure.

The list page has its own state per query: `loading` for page 1, `loadingMore` for later pages
(the grid stays put and only the button shows it), and an error on page *n* that keeps pages 1..n-1
on screen with a retry under them.

The existing throttle banner (`onThrottle` in `anilist.js`) already covers 429 globally and gets
no Browse-specific treatment.

Motion follows the established form: `reducedMotion ? 0 : …` on both duration *and* stagger delay,
as `StatTile.jsx` and `RankBar.jsx` do. `MotionConfig` alone does not suppress non-transform
animations.

---

## 10. Testing

The pure units are covered; the network is not. Same line `prefs.test.js`, `statusRules.test.js`
and `discoverCache.test.js` already draw.

- `route.js` — every route parsed and formatted, round-tripping; query strings with several
  filters; an unknown hash falling back to the shelf; a hash with a trailing slash.
- `season.js` — `nextSeason` at all four boundaries, autumn rolling into the following year's
  winter, alongside the existing `currentSeason` tests.
- `sections.js` — every section produces the arguments its table row claims; `ranked` is true for
  exactly `trending` and `top`.
- `browseCache.js` — 6 h expiry, adult mismatch rejected in *both* the fresh and the stale path,
  season-key mismatch, unparseable JSON treated as absent, wrong `version` treated as absent.
- `browse.js` query generation — the adult argument is omitted when allowed and written as
  `isAdult: false` when not; the document contains one alias per registry entry.

`useBrowse` and `useMediaList` are not unit-tested, consistent with `useDiscover` today.

---

## 11. Scope: three passes

**Pass 1 — the router and Browse.** `route.js`, `useRoute`, `App.jsx` deriving its view from the
route, `sections.js`, `browse.js`, `browseCache.js`, `useBrowse`, `BrowseView`, `BrowseSection`,
`VolumeCard`, and the fifth navbar tab. "View all" is not yet wired. Find is untouched.

**Pass 2 — the list page.** `ListView`, `ListFilters`, `genres.js`, `useMediaList`, and "View all"
becomes live. Depends on Pass 1's registry and router.

**Pass 3 — Find's personal half.** The batched sequel query, recommendations, and the lead story
with its fallback chain, exactly as §4–§5 of `2026-07-27-discover-design.md` specify them. Only
once these are on the page do `TrendingRank` and `SeasonGrid` come off Find.

The order is deliberate: **Find loses its content in the same pass that replaces it.** At no point
between passes is a page empty. Passes 1 and 2 are complete on their own, so Pass 3 can be split
into its own plan without stranding anything.

---

## 12. Out of scope

- **Search inside Browse.** Find owns search. A second field would be two answers to one question.
- **Studio, staff, character or tag browsing.** Genre is the only taxonomy this spec covers.
- **Infinite scroll.** "Load more" is a button, deliberately: an explicit page boundary is what
  makes the rank countable and the request rate predictable.
- **Notifications or a navbar unread count** for new sequels — still out, as in the previous spec.
- **Server-side or cross-device persistence of filters.** They live in the URL and nowhere else.
