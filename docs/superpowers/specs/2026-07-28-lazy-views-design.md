# Lazy views and a pressed-plate skeleton — Design

**Date:** 2026-07-28
**Status:** Approved
**Supersedes:** nothing.

---

## 1. The problem, accurately stated

Two separate blank moments, with different causes. Both were measured in the dev server
on 2026-07-27; the second is structural and survives a production build.

**Blank before React exists.** `index.html` ships an empty `<div id="root">`. Nothing is on
screen until React mounts, and React cannot mount until its whole module graph has arrived.
Measured: 81 requests, 79 of them JS modules, first contentful paint at **1408 ms cold** against
**136 ms warm**. The cache state is what makes it intermittent — the "sometimes the pages are
empty" in the original report.

**Everything on the critical path.** `src/App.jsx` imports all seven views eagerly —
`DiscoverView`, `BrowseView`, `ListView`, `RandomizerView`, `StatsDashboard`, `SettingsView`,
plus the shelf. Opening the app pays for Stats and Settings whether or not they are ever
visited. In a production build this is the single >500 kB chunk the bundler already warns about.

A caveat on the cold number: it was the first load after starting the dev server, so it mixes
Vite's on-demand transform with a cold browser cache. The true cold figure is lower. The shape —
nothing renders until everything has loaded — is what matters and is not a dev artefact.

---

## 2. Decisions

| Question | Decision |
|---|---|
| Which blank moment? | Both. A static shell covers the pre-mount gap; lazy views shorten it. |
| Which views become lazy? | All except the shelf. |
| Skeleton fidelity? | One per view shape, matched to the real layout. |
| Where does Suspense sit? | Inside the view's `motion.div`, not around it. |
| Reduced motion? | Already handled; no new code. |

The shelf stays eager because it is the landing view. Making it lazy would put a skeleton on the
critical path and trade a white screen for a grey one — the same wait, less information.

---

## 3. The static shell

Markup goes directly inside `<div id="root">` in `index.html`. `createRoot().render()` replaces
the container's children on first commit, so there is nothing to tear down and no cleanup code.

The shell is two bands:

- a masthead strip at the real header's height (**65 px**, measured on the live app), carrying
  the bookmark glyph and the SHELF wordmark so the top of the page is stable from the first paint
- a screentone plate below it, in the main container's own geometry
  (`mx-auto w-full max-w-[92rem] px-4 pt-6 sm:px-7 sm:pt-8`)

**Its colours cannot come from `index.css`.** The custom properties `--paper` and `--ink` are
defined there, and `index.css` is imported from `src/main.jsx` — so in the dev server it arrives
with the JS, which is exactly the window the shell exists to cover. Referencing `var(--paper)`
would resolve to nothing during the only moment the shell is on screen.

The shell therefore carries its own colours in an inline `<style>` block in `<head>`, with
literal values for both modes keyed off the `.dark` class the existing theme script sets before
first paint:

```html
<style>
  #boot { background: #ece7dd; color: #141210 }
  .dark #boot { background: #0e0d0c; color: #ece7dd }
</style>
```

Those four values duplicate the theme tokens, which is the price of rendering before the
stylesheet exists. They must be taken from the real tokens in `index.css` at implementation time,
not guessed, and a comment on both sides should say the other exists.

**The height must match.** If the shell's masthead is not the real header's height, the page
visibly jumps at mount — trading one glitch for another. 65 px is the measured value and is
load-bearing; a change to the header's padding invalidates it.

For the same reason no Tailwind class is available to the shell — its geometry is written as
inline styles with literal values.

---

## 4. The lazy boundary

`React.lazy` + dynamic import for:

`DiscoverView`, `BrowseView`, `ListView`, `RandomizerView`, `StatsDashboard`, `SettingsView`.

Left eager:

- `ContinueShelf` and `LibraryGrid` — the landing view
- `Navbar`, `CommandPalette` — always mounted
- `EntryModal`, `DetailModal`, `MergeDialog` — small, and gated behind an interaction rather than
  the initial load. Splitting them is a later question, not this one.

---

## 5. Suspense and the skeletons

A single `<Suspense>` lives **inside** the keyed `motion.div` in `App.jsx`, wrapping the view
switch. Outside it, the fallback would replace the transitioning element rather than participate
in the transition, and under `AnimatePresence mode="wait"` that reads as a flicker between the
outgoing view and the skeleton.

New file `src/components/ui/ViewSkeleton.jsx`, exporting one component per view shape, composed
from the existing primitives in `src/components/ui/Skeleton.jsx` (`Skeleton`, `CoverSkeletonGrid`)
rather than reinventing them:

| View | Skeleton shape |
|---|---|
| `find` | display header block, then a search-field row |
| `browse`, `list` | `CoverSkeletonGrid` |
| `stats` | tile grid, then ranked-bar rows |
| `randomizer` | centred filter row and button block |
| `settings` | stacked setting rows |

The fallback is chosen by the current view, so the placeholder always has the shape of the thing
arriving. Each skeleton reserves roughly the real view's height so the page does not jump when
the chunk lands.

---

## 6. Reduced motion — no new code

`Skeleton` animates via the `animate-shimmer` CSS animation. The reduced-motion block in
`src/index.css` already forces `animation-duration: 0.001ms !important` under both the OS query
and the app's own `data-reduce-motion="always"`. For anyone with the preference on — which
includes this project's author — the skeleton is a static screentone plate with no sweep.

That is correct behaviour and needs nothing added. It is recorded here so a static skeleton is
not later mistaken for a broken one.

---

## 7. Deliberately unchanged

- The shelf, navbar and command palette stay eager.
- The three modals stay eager.
- `AnimatePresence mode="wait"` and the reduced-motion transition handling stay as they are.
- No new dependency. `@testing-library/react` is still deliberately absent.
- No route-level prefetching, no `<link rel="modulepreload">` tuning — measure first.

---

## 8. Verification

No unit tests: this changes module loading and markup, neither of which the existing Vitest suite
observes, and the project deliberately has no component-testing library.

Verified instead by:

1. **Build output** — `npm run build` must emit separate chunks per lazy view instead of one
   bundle, and the >500 kB chunk-size warning should be gone or materially reduced. Record the
   before and after numbers rather than asserting an improvement.
2. **Playwright** — cold first contentful paint compared against the 1408 ms baseline; every view
   opened once to confirm its chunk loads and its skeleton appears; console clean throughout.
3. **No jump at mount** — the shell's masthead and the real one must line up. Check by eye and by
   comparing the header's bounding height before and after hydration.
4. **Reduced motion** — with `reduceMotion: 'always'`, confirm the skeleton renders static.
5. **Shell colours** — load once in each theme with a throttled network profile and confirm the
   shell is never unstyled and never the wrong mode. This is the failure the inline `<style>`
   exists to prevent, so it has to be observed rather than assumed.

---

## 9. Why this needs an implementation plan

Small in diff but spread across `index.html`, `App.jsx`, and a new skeleton module, with one
ordering constraint (the skeletons must exist before `App.jsx` references them) and a measured
constant (65 px) that has to stay in sync with the header. It goes through `writing-plans`.
