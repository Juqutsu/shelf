# Anime / Manga / Manhwa / Manhua Tracker — Design

**Date:** 2026-07-20
**Status:** Approved

A personal, local-first library for tracking manga, manhwa, manhua, and anime. No backend, no login. Data in localStorage with JSON export/import.

## Stack (decided)
- Vite + React, Tailwind CSS
- Framer Motion for animation
- Hand-rolled SVG charts (no chart lib)
- AniList GraphQL (primary), Jikan (fallback lookup)
- Violet accent (`#8b5cf6 → #a78bfa`) on near-black `#0a0a0f`, dark-mode-first, glassmorphism

## Architecture
SPA, no router (in-app view state). Single React context (`LibraryContext`) is the source of truth, backed by localStorage. AniList is the only network dependency; Jikan is fallback.

```
src/
  main.jsx, App.jsx
  lib/        anilist.js  jikan.js  storage.js  types.js
  context/    LibraryContext.jsx
  hooks/      useDebounce.js  useSearch.js
  components/
    Navbar SearchBar SearchResults DetailModal
    library/    LibraryGrid CoverCard ListRow FilterBar StatusPills EmptyState
    randomizer/ RandomizerButton SlotMachine HeroResult
    stats/      StatsDashboard DonutChart BarChart StatTile
    ui/         Skeleton Badge StatusRibbon ProgressBar Toast
```

Components talk to the library only through context actions: `addEntry`, `updateProgress`, `setStatus`, `setScore`, `setNotes`, `removeEntry`. localStorage persistence lives in exactly one place.

## Data model (one JSON object in localStorage)
```js
{
  version: 1,
  entries: {
    [anilistId]: {
      id, type: 'MANGA'|'MANHWA'|'MANHUA'|'ANIME',
      title, coverImage, bannerImage, color,   // cached from AniList → offline render
      totalUnits,                               // chapters/episodes, may be null
      status: 'CURRENT'|'COMPLETED'|'PLANNING'|'PAUSED'|'DROPPED',
      progress, score, notes,
      addedAt, updatedAt
    }
  }
}
```
`type` derived at add-time: AniList `type==='ANIME'` → Anime; else `countryOfOrigin` JP→Manga, KR→Manhwa, CN→Manhua. Cover/banner/color/title cached so the grid renders with zero API calls on load.

## AniList integration
- Search query: paged `Page(media)` with `search`, `type`, `isAdult:false`.
- Detail query: description, banner, genres, chapter/episode counts, avg score.
- Rate limits (~90/min): request queue that spaces calls; on HTTP 429 read `Retry-After` and back off, surfaced as a "slowing down" state, not an error.
- Search debounced ~350ms, cancels stale requests. Skeleton loaders; explicit error + retry.
- Both GraphQL queries commented inline.

## Features
1. **Search & Add** — debounced results (cover, title, type badge, year, score), type filter pills, detail modal (large cover, blurred banner backdrop, description, genres, counts, score), Add with initial status.
2. **Library grid** (centerpiece) — responsive poster grid 2→6+ cols, rounded covers, hover lift + slide-in overlay (title, progress, +1, status), status ribbon + JP/KR/CN/Anime badge, glow tinted by `coverImage.color`. Status pills, type/genre/sort filters, grid⇄list toggle.
3. **Progress** — +1/−1 + direct input, progress bar when total known, `updatedAt` bump → Reading tab auto-sorts recent first, 1–10 score, private notes.
4. **🎲 Pick for me** — from Plan-to-Read/Watch, optional type/genre pre-filter, Framer Motion slot-machine → hero result → "Start reading" moves to Reading.
5. **Stats** — counts by status, summed chapters/episodes, SVG donut (by type) + bar (top genres), mean personal score.

## Design system
`#0a0a0f` base, violet accent, glass navbar/modals (`backdrop-blur` + translucent border), Outfit headings + Inter body (Google Fonts), Framer Motion micro-animations, empty states with personality. Persist on every change; hydrate on load; Export/Import `.json`.

## Out of scope (YAGNI)
No backend/auth/accounts, no AniList OAuth sync, no custom lists, no social/sharing, no PWA/service worker.
