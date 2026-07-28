# Lazy Views and Boot Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put something on screen immediately and stop making the whole app load before any of it renders.

**Architecture:** A static shell inside `#root` covers the window before React mounts; React replaces it on first commit. Six of the seven views move behind `React.lazy`, with a per-view skeleton served from one `<Suspense>` inside the existing keyed `motion.div`, so a switch never shows a bare gap.

**Tech Stack:** React 18, Vite 5, Tailwind, framer-motion, Vitest.

**Spec:** `docs/superpowers/specs/2026-07-28-lazy-views-design.md`

## Global Constraints

- The shelf (`ContinueShelf` + `LibraryGrid`) stays eager — it is the landing view. So do `Navbar`, `CommandPalette`, `EntryModal`, `DetailModal`, `MergeDialog`.
- **Every view is a named export, not a default.** `React.lazy` needs a default, so each import needs `.then((m) => ({ default: m.Name }))`. Getting this wrong yields a blank view with no error in dev and `undefined is not a valid element type` in prod.
- `<Suspense>` goes **inside** the keyed `motion.div`, never around it. Outside, the fallback replaces the transitioning element and flickers under `AnimatePresence mode="wait"`.
- The boot shell cannot use `--paper` / `--ink` / Tailwind: `index.css` is imported from `src/main.jsx`, so in the dev server it arrives during the exact window the shell covers. Literal colours in an inline `<style>` in `<head>`, keyed off `.dark`.
- Exact token values, copied from `src/index.css:14-48` — do not re-derive: light `--paper: 236 231 221` (`#ECE7DD`), light `--ink: 20 18 16` (`#141210`), dark `--paper: 14 13 12` (`#0E0D0C`), dark `--ink: 238 233 223` (`#EEE9DF`).
- The shell's masthead band is **65 px** — the live header's measured height. A mismatch makes the page jump at mount.
- Reuse `Skeleton` and `CoverSkeletonGrid` from `src/components/ui/Skeleton.jsx`. Do not write new shimmer markup.
- No new dependency. `@testing-library/react` stays absent.
- Do not touch `AnimatePresence mode="wait"` or the `reducedMotion` transition handling.
- Commit after every task. Never `--no-verify`.

---

### Task 1: Per-view skeletons

One module holding every fallback shape, so `App.jsx` only picks one.

**Files:**
- Create: `src/components/ui/ViewSkeleton.jsx`
- Read for reference: `src/components/ui/Skeleton.jsx`

**Interfaces:**
- Consumes: `Skeleton`, `CoverSkeletonGrid` from `src/components/ui/Skeleton.jsx`.
- Produces: `ViewSkeleton({ view })` — a single default-less named export taking the current view key (`'find' | 'browse' | 'list' | 'randomizer' | 'stats' | 'settings'`) and rendering the matching placeholder. Unknown keys render the generic block rather than throwing. Task 2 is the only caller.

- [ ] **Step 1: Record the build baseline**

Before changing anything, capture what the bundle looks like now so the improvement can be stated as a number rather than asserted.

Run: `npm run build`

Write the emitted chunk list and sizes into the task report — especially the largest JS chunk and whether the >500 kB warning fires. This is the "before" figure Task 4 compares against.

- [ ] **Step 2: Create the skeleton module**

Create `src/components/ui/ViewSkeleton.jsx`:

```jsx
import { Skeleton, CoverSkeletonGrid } from './Skeleton.jsx'

/**
 * The placeholder a lazy view shows while its chunk is in flight.
 *
 * Each shape traces the real view's layout closely enough that nothing jumps
 * when the chunk lands — that, not decoration, is the whole job. The shimmer
 * lives in Skeleton and is already neutralised under reduced motion by the
 * block in index.css, so these render as static screentone for anyone who
 * asked the app to stop moving.
 */
export function ViewSkeleton({ view }) {
  switch (view) {
    case 'find':
      return <FindSkeleton />
    case 'browse':
    case 'list':
      return <GridSkeleton />
    case 'randomizer':
      return <RandomizerSkeleton />
    case 'stats':
      return <StatsSkeleton />
    case 'settings':
      return <SettingsSkeleton />
    default:
      return <GridSkeleton />
  }
}

// Discover leads with a display headline and a rule, then the search field.
function FindSkeleton() {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="pb-9 pt-8 sm:pt-14">
        <Skeleton className="h-2.5 w-64" />
        <Skeleton className="mt-4 h-14 w-4/5" />
        <Skeleton className="mt-2 h-14 w-3/5" />
        <Skeleton className="mt-6 h-[3px] w-24" />
        <Skeleton className="mt-5 h-3 w-full max-w-md" />
        <Skeleton className="mt-2 h-3 w-2/3 max-w-md" />
      </div>
      <Skeleton className="h-12 w-full" />
    </div>
  )
}

// Browse and the list page are both a filter row over a shelf of covers.
function GridSkeleton() {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="mt-8">
        <CoverSkeletonGrid count={12} />
      </div>
    </div>
  )
}

// A centred column: headline, filter chips, then the roll button.
function RandomizerSkeleton() {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="pb-8 pt-6 text-center sm:pt-10">
        <Skeleton className="mx-auto h-12 w-2/3" />
        <Skeleton className="mx-auto mt-5 h-[3px] w-20" />
        <Skeleton className="mx-auto mt-4 h-3 w-80" />
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Skeleton className="h-8 w-16" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-20" />
      </div>
      <div className="mt-9 flex min-h-[22rem] items-center justify-center">
        <Skeleton className="h-14 w-52" />
      </div>
    </div>
  )
}

// Tiles across the top, then ranked bars.
function StatsSkeleton() {
  return (
    <div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="border-t-[3px] border-rule/20 pt-3">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="mt-3 h-8 w-16" />
          </div>
        ))}
      </div>
      <div className="mt-12 space-y-8">
        {Array.from({ length: 2 }, (_, block) => (
          <div key={block}>
            <Skeleton className="h-2.5 w-32" />
            <div className="mt-4 space-y-3">
              {Array.from({ length: 5 }, (_, row) => (
                <div key={row} className="flex items-center gap-3">
                  <Skeleton className="h-3 w-28 shrink-0" />
                  <Skeleton className="h-3 flex-1" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// A stack of labelled rows, each with a control on the right.
function SettingsSkeleton() {
  return (
    <div className="mx-auto max-w-2xl">
      <Skeleton className="h-10 w-48" />
      <div className="mt-8 space-y-8">
        {Array.from({ length: 3 }, (_, block) => (
          <div key={block}>
            <Skeleton className="h-2.5 w-24" />
            <div className="mt-4 space-y-5">
              {Array.from({ length: 3 }, (_, row) => (
                <div key={row} className="flex items-center justify-between gap-6">
                  <div className="min-w-0 flex-1">
                    <Skeleton className="h-3.5 w-40" />
                    <Skeleton className="mt-2 h-2.5 w-full max-w-sm" />
                  </div>
                  <Skeleton className="h-8 w-28 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Confirm it compiles and nothing regressed**

Run: `npm run build && npm test`
Expected: build succeeds, 88 tests pass. The module is not imported yet, so this only proves it parses and that nothing else broke.

- [ ] **Step 4: Commit**

```bash
git add src/components/ui/ViewSkeleton.jsx
git commit -m "feat(boot): add per-view loading skeletons"
```

---

### Task 2: Lazy views behind one Suspense

**Files:**
- Modify: `src/App.jsx` — the import block (lines 1-19) and the view switch (lines 54-95)

**Interfaces:**
- Consumes: `ViewSkeleton({ view })` from Task 1.
- Produces: no new exports. `App`'s rendered output is unchanged from a user's perspective apart from the fallback.

- [ ] **Step 1: Replace the six eager view imports**

In `src/App.jsx`, delete these six lines:

```jsx
import { DiscoverView } from './components/discover/DiscoverView.jsx'
import { BrowseView } from './components/browse/BrowseView.jsx'
import { ListView } from './components/browse/ListView.jsx'
import { RandomizerView } from './components/randomizer/RandomizerView.jsx'
import { StatsDashboard } from './components/stats/StatsDashboard.jsx'
import { SettingsView } from './components/settings/SettingsView.jsx'
```

Change the React import on line 1 to bring in `lazy` and `Suspense`:

```jsx
import { lazy, Suspense, useState } from 'react'
```

Add the `ViewSkeleton` import alongside the other `ui` imports:

```jsx
import { ViewSkeleton } from './components/ui/ViewSkeleton.jsx'
```

Then add the lazy declarations after the import block, above the `App` component's JSDoc:

```jsx
// Everything but the shelf loads on demand. The shelf is the landing view, so
// putting it behind a chunk would trade a white screen for a grey one.
//
// Each view is a named export and lazy() wants a default, hence the shim. Get
// it wrong and dev renders a blank view with no error while prod throws
// "undefined is not a valid element type" — so it is spelled out every time
// rather than abstracted into a helper that hides which name is being picked.
const DiscoverView = lazy(() =>
  import('./components/discover/DiscoverView.jsx').then((m) => ({ default: m.DiscoverView })),
)
const BrowseView = lazy(() =>
  import('./components/browse/BrowseView.jsx').then((m) => ({ default: m.BrowseView })),
)
const ListView = lazy(() =>
  import('./components/browse/ListView.jsx').then((m) => ({ default: m.ListView })),
)
const RandomizerView = lazy(() =>
  import('./components/randomizer/RandomizerView.jsx').then((m) => ({ default: m.RandomizerView })),
)
const StatsDashboard = lazy(() =>
  import('./components/stats/StatsDashboard.jsx').then((m) => ({ default: m.StatsDashboard })),
)
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView.jsx').then((m) => ({ default: m.SettingsView })),
)
```

- [ ] **Step 2: Wrap the view switch in Suspense**

Inside the `motion.div` (currently lines 65-94), wrap the whole block of `{view === … && …}` expressions in a single `<Suspense>`. The shelf block stays inside it — it is eager, so it simply never suspends, and keeping one boundary is simpler than two branches.

The result, replacing lines 65-94:

```jsx
            >
              {/* Inside the motion.div on purpose. Outside it, the fallback
                  would replace the element AnimatePresence is transitioning,
                  and mode="wait" turns that into a flicker between the
                  outgoing view and the skeleton. */}
              <Suspense fallback={<ViewSkeleton view={view} />}>
                {view === 'library' && (
                  <div className="space-y-10">
                    <ContinueShelf onOpen={openSheet} />
                    <LibraryGrid onOpenEntry={openSheet} onGoSearch={() => goSearch()} />
                  </div>
                )}

                {view === 'find' && <DiscoverView onPick={setDetailMedia} seedQuery={seedQuery} />}

                {view === 'browse' && (
                  <BrowseView tab={route.params.tab} onPick={setDetailMedia} onNavigate={navigate} />
                )}

                {view === 'list' && (
                  <ListView
                    tab={route.params.tab}
                    section={route.params.section}
                    filters={route.query}
                    onPick={setDetailMedia}
                    onNavigate={navigate}
                  />
                )}

                {view === 'randomizer' && <RandomizerView />}

                {view === 'stats' && <StatsDashboard />}

                {view === 'settings' && <SettingsView />}
              </Suspense>
            </motion.div>
```

- [ ] **Step 3: Verify the chunks actually split**

Run: `npm run build`

Expected: the output now lists separate JS chunks for the lazy views instead of one bundle. Record the new chunk list and the largest chunk size, and compare against the baseline from Task 1 Step 1. If there is still exactly one large chunk, the lazy imports are not taking effect — stop and report rather than continuing.

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`

Open every view once — Shelf, Find, Browse, a list page reached from Browse, Pick, Stats, Settings. For each, confirm:
1. The view renders its real content (not a blank area — that is the named-export shim failing).
2. The console is clean. In particular no "undefined is not a valid element type".
3. Navigating back to Shelf still works.

The skeleton may flash too briefly to see on localhost; that is expected and is not evidence of a problem. Throttle the network in devtools to observe it if you want to confirm the shape.

- [ ] **Step 5: Run the suite**

Run: `npm test`
Expected: 88 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/App.jsx
git commit -m "perf(boot): load every view but the shelf on demand"
```

---

### Task 3: The boot shell

**Files:**
- Modify: `index.html` — add a `<style>` block in `<head>` and shell markup inside `#root`

**Interfaces:**
- Consumes: the `.dark` class that the existing inline theme script (already in `<head>`) sets before first paint.
- Produces: nothing importable. `createRoot().render()` replaces `#root`'s children on first commit, so no JavaScript removes this.

- [ ] **Step 1: Add the shell's own colours**

In `index.html`, directly after the existing inline theme script's closing `</script>`, add:

```html
    <!-- The shell below renders before index.css exists — that stylesheet is
         imported from main.jsx, so in dev it arrives during the exact window
         the shell covers. These four values therefore duplicate the --paper
         and --ink tokens in src/index.css (:root and .dark). If those change,
         change these. -->
    <style>
      #boot { background: #ece7dd; color: #141210 }
      #boot-rule { background: rgba(20, 18, 16, 0.14) }
      #boot-mark { background: #e6006a }
      #boot-plate { background: #dfd9cd }
      .dark #boot { background: #0e0d0c; color: #eee9df }
      .dark #boot-rule { background: rgba(238, 233, 223, 0.14) }
      .dark #boot-plate { background: #23201d }
    </style>
```

- [ ] **Step 2: Add the shell markup**

Replace `<div id="root"></div>` with:

```html
    <div id="root">
      <!-- Replaced wholesale by createRoot().render() on React's first commit.
           The masthead band is 65px because that is the live header's measured
           height — if they disagree, the page visibly jumps at mount. -->
      <div id="boot">
        <div style="height: 65px; display: flex; align-items: center; gap: 10px; padding: 0 16px; max-width: 92rem; margin: 0 auto">
          <span id="boot-mark" style="display: block; width: 18px; height: 28px; clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)"></span>
          <span style="font: 800 17px/1 system-ui, sans-serif; letter-spacing: -0.02em">SHELF</span>
        </div>
        <div id="boot-rule" style="height: 1px"></div>
        <div style="max-width: 92rem; margin: 0 auto; padding: 24px 16px 0">
          <div id="boot-plate" style="height: 60vh"></div>
        </div>
      </div>
    </div>
```

- [ ] **Step 3: Verify both themes, and the mount**

Run: `npm run dev`

1. Load with the OS in light mode, then in dark mode (or flip the app's theme in Settings and reload). The shell must arrive in the right mode and never flash the other one.
2. Throttle the network to "Slow 3G" in devtools and reload. The shell must be visible and correctly coloured for the whole pre-mount window — never unstyled black-on-white.
3. Watch the header as React mounts. It must not jump. If it does, measure the real header and correct the 65px in both the markup and this plan.

- [ ] **Step 4: Confirm nothing lingers**

With the app loaded, in the devtools console:

```js
document.getElementById('boot')
```

Expected: `null`. React has replaced the container's children. If it returns an element, the shell is being rendered alongside the app and needs investigating — do not paper over it by deleting the node manually.

- [ ] **Step 5: Run the suite and build**

Run: `npm test && npm run build`
Expected: 88 tests pass, build succeeds.

- [ ] **Step 6: Commit**

```bash
git add index.html
git commit -m "perf(boot): print a shell before React arrives"
```

---

### Task 4: Measure it

The whole point was a number. This task confirms it moved and writes down by how much.

**Files:**
- No source changes expected. If this task finds a defect, fix it here and say what changed.

**Interfaces:**
- Consumes: everything from Tasks 1-3.
- Produces: nothing.

- [ ] **Step 1: Compare bundles**

Run: `npm run build`

Put the before (Task 1 Step 1) and after chunk lists side by side in the report. State the largest-chunk size both ways, and whether the >500 kB warning still fires. If the main chunk did not shrink meaningfully, say so plainly rather than reporting the change as a success.

- [ ] **Step 2: Measure first paint cold**

Run: `npm run dev`, then drive Playwright at the printed URL.

With the browser cache disabled, load the page and read:

```js
performance.getEntriesByType('paint').map((p) => ({ name: p.name, at: Math.round(p.startTime) }))
performance.getEntriesByType('resource').length
```

Baseline to compare against, measured 2026-07-27 before this work: first contentful paint **1408 ms cold / 136 ms warm**, **81 requests**.

Note honestly that the baseline's cold figure included Vite's first on-demand transform, so it flatters any comparison. Report both the raw numbers and that caveat rather than claiming a clean speedup.

- [ ] **Step 3: Walk every view**

With Playwright, visit Shelf, Find, Browse, a list page, Pick, Stats, Settings. For each: the real content renders, and the console stays clean. Report anything that did not render, naming the view.

- [ ] **Step 4: Check reduced motion**

In the console:

```js
const p = JSON.parse(localStorage.getItem('shelf.prefs.v1') || '{}')
p.reduceMotion = 'always'
localStorage.setItem('shelf.prefs.v1', JSON.stringify(p))
```

Reload, then throttle the network and open Stats. The skeleton must appear as a static screentone plate with no sweep. Set the preference back to `'system'` afterwards.

- [ ] **Step 5: Commit any fixes**

```bash
git add -A
git commit -m "fix(boot): <what the measurement pass actually found>"
```

Skip if nothing needed fixing. Do not create an empty commit.

---

## Self-review notes

- **Spec coverage.** §3 (static shell) → Task 3. §4 (lazy boundary) → Task 2 Step 1. §5 (Suspense placement and skeletons) → Task 1 and Task 2 Step 2. §6 (reduced motion, no new code) → Task 4 Step 4 verifies it rather than implementing it. §8 (verification) → Task 4.
- **One spec correction carried into this plan.** The spec's example CSS used `color: #ece7dd` for dark mode. The real token at `src/index.css:46` is `--ink: 238 233 223` = `#EEE9DF`. The spec itself said the values had to be taken from the real tokens rather than guessed; this is that. Task 3 uses the correct value.
- **One thing the spec did not spell out.** Every view is a named export, so `React.lazy` needs the `.then((m) => ({ default: m.Name }))` shim. It is the single most likely way this change silently breaks, so it is a Global Constraint and is repeated in Task 2's code.
- **Type consistency.** `ViewSkeleton({ view })` is defined in Task 1 and called with exactly that prop in Task 2. The lazy component names match the names removed from the import block one for one.
