# 📚 Shelf — anime & manga tracker

A personal, local-first library for tracking **manga, manhwa, manhua, and anime**. Search AniList (with a Jikan/MyAnimeList fallback), build a beautiful cover-grid library, track progress, roll a randomizer for what to read next, and see your stats. No backend, no login — everything lives in your browser and can be exported to a `.json` backup.

Dark-mode-first, violet accent, glassmorphism, and smooth micro-animations throughout.

## Features

- **Search & Add** — debounced live search of AniList with type filter pills (Manga / Manhwa / Manhua / Anime). Type badges (JP/KR/CN/Anime) are derived from `countryOfOrigin`. A detail modal shows a blurred banner backdrop, cover, description, genres, counts, and score.
- **Library cover grid** — responsive poster grid (2 cols on mobile → 6+ on desktop) with hover-lift overlays, per-card status ribbons, a dynamic glow tinted by each cover's dominant color, progress bars, and a compact list view toggle. Filter by status / type / genre and sort by last-updated, date-added, score, or title.
- **Progress tracking** — +1 / −1 and direct input, personal 1–10 score, private notes. Reaching the total auto-completes; the Reading tab auto-sorts by most recently updated.
- **🎲 Pick for me** — a slot-machine randomizer over your Plan-to-Read/Watch list, with optional type/genre pre-filters, landing on a hero card with "Start reading".
- **Stats** — totals by status, chapters read / episodes watched, a recharts donut (by type) and bar chart (top genres), and your mean score.
- **Backup** — Export / Import the whole library as a `.json` file.

## Design

- **Light ("Paper") and dark ("Ink") themes**, toggled from the navbar and remembered. The initial theme follows your OS preference and is applied before first paint (no flash). Colors are driven by semantic CSS variables (`--canvas`, `--surface`, `--fg`, `--accent`, `--line`…) mapped to Tailwind tokens, so one set of classes styles both modes.
- **Type:** Bricolage Grotesque (display) + Inter (body).
- **Signature:** the chrome stays neutral so the *covers* are the hero — each detail view and the randomizer hero re-theme around the cover's dominant color (`coverImage.color`).

## Tech

- **React + Vite**, **Tailwind CSS** (semantic-token theming), **Framer Motion**
- **lucide-react** for icons, **recharts** for the stats donut + bar charts
- **AniList GraphQL** (`https://graphql.anilist.co`, no key) as the primary source; **Jikan** as a fallback lookup
- All data in `localStorage` under a single key (`shelf.library.v1`)

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build to dist/
npm run preview  # preview the production build
```

## Project layout

```
src/
  lib/          anilist.js (rate-limit-aware client) · jikan.js · storage.js · types.js
  context/      LibraryContext.jsx   # single source of truth, persists to localStorage
                ThemeContext.jsx     # Paper/Ink theme state + persistence
  hooks/        useDebounce.js · useSearch.js
  components/
    Navbar · SearchBar · SearchResults · DetailModal
    library/    LibraryGrid · CoverCard · ListRow · FilterBar · StatusPills · EntryModal · EmptyState
    randomizer/ RandomizerView · SlotMachine · HeroResult · pick.js
    stats/      StatsDashboard · DonutChart · BarChart · StatTile
    ui/         Skeleton · Badge · StatusRibbon · ProgressBar · StatusMenu · Toast
```

## Notes

- AniList is rate limited to ~90 req/min. Requests are serialized through a spacing queue and back off on HTTP 429 (surfaced as a gentle "slowing down…" banner).
- Cover / banner / color / title are cached into each library entry at add-time, so the grid renders instantly on load with **zero** API calls.
- One gotcha worth knowing: AniList treats an explicitly-`null` `type:` argument as "match nothing", so the search client omits the argument entirely for the "all types" query (see `src/lib/anilist.js`).

## Customizing the randomizer

The pick-selection strategy is intentionally isolated in [`src/components/randomizer/pick.js`](src/components/randomizer/pick.js). The default is a uniform pick that avoids immediately repeating the previous result — swap in score-weighting or backlog-age weighting there if you'd like.
