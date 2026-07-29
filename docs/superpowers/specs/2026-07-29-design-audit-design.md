# Design audit: Shelf, whole project — Design

**Date:** 2026-07-29
**Status:** Proposed
**Supersedes:** nothing. Extends the Tankōbon system defined in
`2026-07-20-anime-manga-tracker-design.md`.

---

## 0. Design read

Reading this as: **a product app** (personal media tracker) for a single reader on their own
device, with a **Tankōbon / Riso print** language, leaning toward the project's existing
token system plus Tailwind utilities. This is a **redesign in preserve mode**, not a
greenfield build: the visual language is deliberate, committed, and already rejected the
generic alternative once (dark-glass-violet, thrown out 2026-07-27).

Dials read off the existing app rather than assigned fresh:

| Dial | Value | Read from |
|---|---|---|
| `DESIGN_VARIANCE` | 6 | Asymmetric two-column Discover, ranked-list-beside-grid, left-aligned heads. Not chaotic; deliberately printed. |
| `MOTION_INTENSITY` | 5 | Layout-id sliding rules, spring sheets, staggered tiles. Real but restrained. Fully reduced-motion gated. |
| `VISUAL_DENSITY` | 5 | Cover grids up to 8 across, mono numerals, hairline separators instead of boxes. |

These are the current values and this spec keeps them. Nothing below raises a dial.

**Scope caveat, stated up front.** The anti-slop skill is written for landing pages and
portfolios and says so. Shelf is dense product UI. Where a rule targets marketing decoration
(eyebrow rationing, hero stack limits, logo walls) it is applied only to the six view headers,
which genuinely are hero-shaped. Where a rule is craft (contrast, em-dashes, layout repetition,
keyboard reachability) it is applied everywhere.

---

## 1. What is not broken

Recording this first, because the largest risk in a design audit is churning work that is
already right.

**The design system is real and it is not AI slop.** Concretely:

- **Palette.** Two inks on paper: fluorescent pink `#E6006A` and federal blue `#1A3AC7`.
  Not AI-purple, not the beige/brass/espresso premium-consumer default. One accent, used
  identically on every surface, across every view. Colour-consistency lock: held.
- **Type.** Archivo's variable width axis (62-125) carries hierarchy, so one superfamily
  produces three voices. Space Mono sets every number, which is the correct call for an app
  that is mostly counters. No serif reached for as a shortcut to "premium". No Inter default.
- **Shape.** Radius 3px for plates, 2px for bands. One scale, no pills mixed into a square
  layout. Shape-consistency lock: held.
- **Materiality.** `.plate` explicitly replaces glass cards. Shadows are tinted warm
  (`--cast: 74 62 44`), never neutral black on light stock. The primary button's misregistered
  3px blue offset is a real print idea, not a glow.
- **Theme.** Both modes designed from tokens, one theme locked per page, pre-paint script in
  `index.html:14-36` prevents the flash. No section inverts mid-scroll.
- **Motion.** Every animation is motivated and every one is reduced-motion gated, both
  globally (`src/index.css:152-172`) and per-component via `usePrefs().reducedMotion`.
  Zero `window.addEventListener('scroll')` in the codebase.
- **States.** Loading, empty, and error are all present and all designed. Skeletons are
  screentone plates matched to the real layout, not grey pulses. Every async strand carries
  its own error with its own retry, so one failure does not take the page down.
- **No fake product UI.** No div-built screenshots, no hand-rolled decorative SVG. Covers are
  real remote images. The wordmark is a single geometric clip-path, which is the allowed case.
- **Copy voice.** Concrete verbs, no "Elevate / Seamless / Unleash", no invented brand slop.

The findings below are defects inside a good system, not a case for replacing it.

---

## 2. Findings

Severity-ordered. Each is a concrete file and line.

### F1 — Light mode fails WCAG AA on body text and on every inline link (blocking)

Measured contrast ratios against the actual token values:

| Pair | Ratio | Verdict |
|---|---|---|
| `--ink-muted` on `--paper` (light) | **3.90** | fail, needs 4.5 |
| `--ink-muted` on `--paper-2` (light) | **4.34** | fail |
| `--riso` on `--paper` (light) | **3.73** | fail |
| `--ink-muted` on `--paper` (dark) | 5.86 | pass |
| `--riso` on `--paper` (dark) | 5.87 | pass |
| `--ink` on `--paper` (both) | 15.16 / 16.05 | pass AAA |

Dark mode ("Ink") is clean throughout. Light mode ("Newsprint") is the broken one, and it is
the default for any reader whose OS is set to light.

This is not a corner case. `text-ink-muted` is the body colour for the hero subtext on
Discover (`DiscoverView.jsx:32`), Browse, Settings and Randomizer; for `EmptyState` body copy;
for the synopsis in `DetailModal.jsx:182`; and for every `.eyebrow` in the app at 10px.
`text-riso` is the colour of every inline recovery link: "Try again"
(`BrowseView.jsx:60`, `TrendingRank.jsx:30`, `SeasonGrid.jsx:32`, `ListView.jsx:72`),
"Clear them" (`ListView.jsx:81`), "Back to Browse" (`ListView.jsx:26`), "View all →"
(`BrowseSection.jsx:18`). The controls a reader needs *when something has already gone wrong*
are the least readable text on the page.

Compounding it: much of that muted text is set at 9-11px (`ContinueShelf.jsx:128,161,164`,
`Navbar.jsx:49`, `SeasonGrid.jsx:53`), so it is small *and* low-contrast.

### F2 — Em-dashes in user-visible strings (blocking)

Seven, in the strings a reader actually sees. Code comments are out of scope.

| File | Line | String |
|---|---|---|
| `index.html` | 9 | `<title>Shelf — anime & manga tracker</title>` |
| `SignInDialog.jsx` | 92 | `Everything here stays yours —` |
| `ListView.jsx` | 138 | `That page didn't load — try again` |
| `VolumeCard.jsx` | 21 | aria-label: `${title} — on your shelf` |
| `CommandPalette.jsx` | 153 | toast: `${entry.title} — ${entry.progress + 1}` |
| `EntryModal.jsx` | 178 | `'—'` as the unrated-score placeholder |
| `StatsDashboard.jsx` | 57 | `'—'` as the mean-score placeholder |

The title tag is the single most-seen string in the product; it sits in the browser tab on
every visit.

### F3 — Six page headers, six hand-tuned scales, zero shared component

Every view re-derives the same header from scratch: a screentone band, an eyebrow, an
uppercase clamp headline, a riso rule. The values have drifted apart with no rule behind the
difference:

| View | Headline clamp | Rule width | Top padding |
|---|---|---|---|
| `DiscoverView.jsx:26` | `clamp(2.4rem, 7.5vw, 4.25rem)` | `w-24` | `pt-8 sm:pt-14` |
| `BrowseView.jsx:29` | `clamp(2.2rem, 6vw, 3.6rem)` | `w-24` | `pt-8 sm:pt-12` |
| `SettingsView.jsx:84` | `clamp(2.1rem, 6.5vw, 3.4rem)` | `w-20` | `pt-8 sm:pt-12` |
| `RandomizerView.jsx:53` | `clamp(2rem, 6vw, 3.25rem)` | `w-20` | `pt-6 sm:pt-10` |
| `ListView.jsx:53` | `clamp(2rem, 5vw, 3.2rem)` | `w-24` | `pt-3` |
| `StatsDashboard.jsx:70` | `clamp(1.8rem, 5vw, 2.75rem)` | `w-16` | `pt-4` |

Six vw coefficients between 5 and 7.5 means the six headers cross each other at different
viewport widths: at some window sizes Discover is much larger than Browse, at others they are
close. There is no design intent encoded here, only copy-paste drift. The screentone band
height drifts the same way (`h-44`, `h-40`, `h-36`, `h-36`, `h-32`).

### F4 — Browse is five identical rows

`BrowseView.jsx:65-85` maps every section through one `BrowseSection`, and
`BrowseSection.jsx:26,32` renders `grid-cols-3 sm:grid-cols-6` for all of them. Five sections,
five identical six-across cover walls, one after another. Nothing tells the reader that
"Trending now" is ranked and "All time popular" is not, except a small obi on the card.

Discover already solves exactly this problem correctly: `TrendingRank` is a typographic
ranked list and `SeasonGrid` is a cover grid, sitting side by side, and the difference in form
*is* the difference in meaning. Browse does not borrow it.

### F5 — `.eyebrow` does three unrelated jobs, one of which is wrong

`.eyebrow` (`src/index.css:353-363`) is applied at 13 call sites in three distinct roles:

1. **Section label** — `SectionHead.jsx:12`, `StatTile.jsx:24`, `MergeDialog.jsx:39,43`.
2. **Page kicker above a headline** — `DiscoverView.jsx:25`, `BrowseView.jsx:28`,
   `SettingsView.jsx:83`, `ListView.jsx:50`, `HeroResult.jsx:33`, `SlotMachine.jsx:76`.
3. **Interactive control** — `BrowseSection.jsx:18` ("View all →"), `ListView.jsx:40`
   ("← Browse"), `ListFilters.jsx:41` ("Clear").

Role 3 is the defect: a button that is styled exactly like a static label is a real usability
problem, not a taste one. "View all →" appears in the same 10px muted mono as the section
label two centimetres to its left. Only the arrow and a hover underline distinguish them, and
per F1 the colour that is supposed to mark it as interactive fails contrast anyway.

Roles 1 and 2 also put the app over the skill's eyebrow budget (max `ceil(sections / 3)`):

| View | Eyebrow instances | Budget |
|---|---|---|
| Browse | 11 | 2 |
| Stats | 7 | 2 |
| Settings | 5 | 2 |
| Discover | 3 | 1 |

For an app, `SectionHead` earning an eyebrow every time is defensible — it is structure, not
decoration. The **page kickers** are the marketing-shaped ones, and three of them say nothing
(see F6).

### F6 — Kicker copy is filler, and one line burns four middle dots

| File | Line | Current | Problem |
|---|---|---|---|
| `DiscoverView.jsx` | 25 | `AniList · manga · manhwa · manhua · anime` | Four separators in one line. Names the data source and lists categories the reader did not ask about. Says nothing the page does not already show. |
| `BrowseView.jsx` | 28 | `AniList · the whole catalogue` | "the whole catalogue" is performative. |
| `BrowseView.jsx` | 53 | `manga · manhwa · manhua` | Two more separators, same category list again. |
| `ListView.jsx` | 51 | `{tab} · sorted by popularity` | Three of five anime sections sort by popularity, so this is near-constant and carries almost nothing. |
| `SettingsView.jsx` | 83 | `Preferences · this device only` | The only kicker carrying real information (data locality), and it is duplicated verbatim by the paragraph four lines below it. |

Middle-dot count across the app: 14. The convention is at most one per line.

### F7 — The primary card on the shelf is not keyboard reachable

`ContinueShelf.jsx:109-111`: `ContinueCard` is a `<div onClick={() => onOpen(entry)}>`. No
`role`, no `tabIndex`, no key handler. It is not focusable and not activatable without a
mouse.

This is the first interactive element on the app's landing view and the primary way into an
in-progress title. The `+1` button nested inside it *is* a real `<button>`, so a keyboard user
can reach the increment but cannot open the entry.

Lower severity in the same area: `StatusPills.jsx:26` uses `aria-pressed` on what is
semantically a tab set. Toggle-button semantics announce "pressed / not pressed" where
"selected, 2 of 6" is the accurate reading.

### F8 — Mixed apostrophe and quote characters

`RandomizerView.jsx:54` renders `What's next?` with a straight ASCII apostrophe, in the
largest headline on that page. `RandomizerView.jsx:58` does the same for `you've`. Meanwhile
`BrowseView.jsx:30`, `ListView.jsx:71,138` and `TrendingRank.jsx:29` correctly use `&apos;`,
and `CommandPalette.jsx:101,194` use real curly quotes `" "`. Three conventions in one
codebase, and the one visible at 52px is the wrong one.

### F9 — Stack drift against the house rules (low, mechanical)

- **`min-h-screen`** at `App.jsx:50`. On iOS Safari the address bar makes `100vh` taller than
  the visible viewport, so the shell overflows on first paint and settles on scroll. Should be
  `min-h-[100dvh]`.
- **`framer-motion`** imported in 20 files. The package is now `motion`, imported from
  `motion/react`; `framer-motion` is a maintained legacy alias. Not urgent, but it is a
  one-command codemod and the alias will not live forever.
- **`lucide-react`** in 21 files. Discouraged as a fresh choice, explicitly acceptable when the
  project already depends on it. **No change proposed.** Swapping 21 files of icon imports for
  a taste preference is churn with no user-visible benefit.

### F10 — Not a finding: things that look like violations and are not

Stated so they do not get "fixed" later by someone reading the rules mechanically:

- **Coloured squares in `StatusPills.jsx:34`** are not decorative dots. They are the status ink,
  and every one ships beside its own name, which is the documented carve-out.
- **`SyncStamp`'s `SYNCING…` / `OFFLINE · 3 PENDING`** is real semantic state in an app, not a
  build-version footer on a marketing page.
- **The centred Randomizer hero** is centred because the slot machine below it is centred. The
  anti-centre bias targets marketing heroes, not a symmetric interactive object.
- **`alt=""` on covers** is correct. Every cover sits inside a button or link whose accessible
  name is the title, so alt text would double-announce.

---

## 3. Decisions

| Question | Decision |
|---|---|
| Replace the Tankōbon system? | **No.** It is coherent and deliberate. Every change below works inside it. |
| Fix light-mode contrast by lightening the paper or darkening the ink? | Darken `--ink-muted`; add a dedicated `--riso-text` token. Paper is the brand surface and does not move. |
| Change the brand pink for contrast? | **No.** `--riso` stays `#E6006A` for fills, marks and rules. Only *text set in riso* switches to a text-safe variant. |
| Em-dash replacements | Restructure the sentence (period, comma, or colon). Never swap in an en-dash. For empty numeric slots use a plain hyphen. |
| Header consolidation | One `PageHead` component. One clamp, one rule width, one band height, for all six views. |
| Browse rhythm | Give the registry a `display` field. Ranked sections render as a ranked list, the rest as grids. Reuse Discover's existing components. |
| `.eyebrow` for buttons | Split out `.eyebrow-action`: same size and tracking, but riso-text coloured, with an underline offset and a real hover/active state. |
| Kicker copy | Delete on Discover and Browse. Keep on Settings, drop the duplicate paragraph. Rewrite on ListView to carry the result count. |
| `lucide-react` → Phosphor | **No.** Documented as an accepted exception. |
| `framer-motion` → `motion/react` | Yes, but as its own mechanical commit, not mixed into design work. |

---

## 4. The work

Grouped so each group is independently shippable and independently verifiable.

### Group A — Contrast (fixes F1)

`src/index.css`, `:root` block only. Dark mode is already compliant and does not change.

```css
:root {
  --ink-muted: 104 96 85;   /* was 122 113 100. 5.02:1 on paper, 5.59:1 on paper-2 */
  --riso-text: 186 0 86;    /* riso-deep. 5.29:1 on paper. Text only. */
}
.dark {
  --riso-text: 255 62 145;  /* riso itself already clears AA on the black page */
}
```

`tailwind.config.js` gains `riso.text` alongside the existing `riso.deep`.

Then replace `text-riso` with `text-riso-text` at the eight inline-link sites listed in F1.
`bg-riso`, `border-riso`, and the rules and marks are untouched — this is a text-colour token,
not a palette change.

**One constraint this introduces:** `--ink-muted` on `--paper-3` measures 4.40 and stays below
AA. `--paper-3` is a well and track colour and carries no text today. Add a comment in
`index.css` saying so, so a future well does not quietly become a text surface.

**Reason to sequence this first:** it is the only finding that makes the product unusable for
someone, and it is roughly fifteen lines.

### Group B — Em-dashes and apostrophes (fixes F2, F8)

Seven string rewrites plus three character fixes:

- `index.html:9` → `Shelf: anime and manga tracker`
- `SignInDialog.jsx:92` → split into two sentences at the dash
- `ListView.jsx:138` → `That page didn't load. Try again.`
- `VolumeCard.jsx:21` → `${title}, on your shelf`
- `CommandPalette.jsx:153` → `${entry.title}: ${entry.progress + 1}`
- `EntryModal.jsx:178` and `StatsDashboard.jsx:57` → `'-'`
- `RandomizerView.jsx:54,58` → `&apos;`, matching the rest of the codebase

Then a repo convention, enforced by a test over `src/**/*.jsx` and `index.html`: no `—` or `–`
outside a comment. The rule has been broken seven times by hand; it should not depend on
remembering.

### Group C — `PageHead` (fixes F3, and half of F5 and F6)

New `src/components/ui/PageHead.jsx`. Props: `title`, `kicker` (optional), `subtitle`
(optional), `align` (default `left`, `center` for Randomizer).

One set of values for every view:

- Headline `clamp(2rem, 5.5vw, 3.6rem)`, `fs-xwide`, uppercase, `leading-[0.9]`,
  `tracking-[-0.035em]`
- Riso rule `h-[3px] w-20`
- Screentone band `h-36` with `tone-fade`
- Top padding `pt-8 sm:pt-12`, which also brings every view under the `pt-24` cap

Discover's current `4.25rem` maximum is the outlier and comes down to `3.6rem`. It is the
entry view, but it is not a landing page, and a headline larger than the content beneath it is
the thing the size was borrowed from.

Then delete the six hand-rolled headers and the six screentone spans.

### Group D — Browse rhythm (fixes F4)

`sections.js` already carries `ranked` and `listLayout`. Promote them into one `display`
field: `'grid'` or `'rank'`.

`BrowseSection.jsx` branches on it. The `'rank'` branch renders the existing `TrendingRank`
markup, lifted into a shared `RankedList` component that both Discover and Browse import.
This is extraction, not new design: the component already exists and already works.

Result on the anime tab: Trending (ranked list), Popular this season (grid), Upcoming next
season (grid), All time popular (grid), Top 100 (ranked list). Two forms alternating instead
of five identical walls, and the form now tells the reader whether order is meaningful.

### Group E — Eyebrow roles and kicker copy (fixes F5, F6)

New `.eyebrow-action` in `index.css`, beside `.eyebrow`: same 10px mono and 0.18em tracking,
but `color: rgb(var(--riso-text))`, `text-decoration-thickness: 1px`,
`text-underline-offset: 3px`, and a real hover and `:active` state. Applied at the three
interactive sites (`BrowseSection.jsx:18`, `ListView.jsx:40`, `ListFilters.jsx:41`).

Copy:

- `DiscoverView.jsx:25` — delete. The headline and the search field say it.
- `BrowseView.jsx:28` — delete.
- `BrowseView.jsx:53` — `manga · manhwa · manhua` → `Manga, manhwa and manhua`.
- `ListView.jsx:51` — `{tab} · sorted by {sort}` → `{total} titles, sorted by {sort}`. A
  changing number is worth a line; a constant word is not.
- `SettingsView.jsx:83` — keep the kicker, delete the duplicate paragraph at line 88.

That takes Discover to 2 eyebrows (budget 1, and both are `SectionHead`), Browse to 5 label
plus 5 action, and drops the middle-dot count from 14 to 6.

### Group F — Keyboard reachability (fixes F7)

`ContinueShelf.jsx` — `ContinueCard`'s outer `<div>` becomes a `<button type="button">` with
the existing `plate` classes plus `text-left`. The nested `+1` button stays where it is; it
already calls `stopPropagation`, but nested buttons are invalid HTML, so it moves to a sibling
in a flex row and the card button wraps only the cover and the metadata.

`StatusPills.jsx` — `aria-pressed` becomes `role="tab"` / `aria-selected` on a
`role="tablist"` container.

### Group G — `min-h-[100dvh]` and the motion codemod (fixes F9)

`App.jsx:50` one word. Then `framer-motion` → `motion/react` across 20 files, `motion` added
to `package.json`, `framer-motion` removed. Mechanical, separate commit, no visual diff.

---

## 5. Not in this spec

- **Lazy views and the boot shell.** Already designed in
  `2026-07-28-lazy-views-design.md` and planned in `plans/2026-07-28-lazy-views.md`, still
  unimplemented. That work is orthogonal to everything here and should land on its own.
- **Icon library migration.** Decided against, above.
- **New views or features.** This is an audit of what exists.
- **Anything touching sync, storage, or auth.** Untouched by every group.

---

## 6. Verification

Each group is checkable, and the check is not "it looks fine".

| Group | Check |
|---|---|
| A | Re-run the contrast script against the new token values. Every text pair in both themes ≥ 4.5:1, except `ink-muted` on `paper-3`, which is documented as a non-text surface. |
| B | `grep -rn '[—–]' src index.html` returns only comment lines. The new test enforces it on every run. |
| C | Every view header renders from `PageHead`. Zero remaining `clamp(` in a view component. |
| D | Anime and manga Browse tabs each show two ranked lists and three grids, in registry order. |
| E | `grep -c eyebrow` splits into label and action sites with no overlap. Middle-dot count ≤ 6. |
| F | Tab to the first Continue card, press Enter, the entry sheet opens. Screen reader announces the status tabs as a tab list. |
| G | `grep -rn "framer-motion" src` returns nothing. Hero view fills the viewport on an iOS Safari device with the address bar visible. |

The whole existing suite (`npm test`) must stay green through every group. None of this work
touches the pure modules that suite covers, so a red test means something was changed that
should not have been.

---

## 7. Honest summary

Shelf is not an AI-slop project. The palette, type system, materiality and motion discipline
are stronger than most hand-built apps, and the visual language was chosen against a
generic alternative rather than defaulted into.

What it has instead is **drift**: six headers that were each written once and never
reconciled, one utility class doing three jobs, a section renderer that stopped varying, and
a light-mode palette that was tuned by eye and never measured. F1 is a genuine accessibility
failure and should ship first. F2 through F8 are the difference between a good system and a
system that is actually applied.
