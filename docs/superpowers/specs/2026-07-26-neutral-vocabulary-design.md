# Neutral vocabulary for a mixed shelf — Design

**Date:** 2026-07-26
**Status:** Approved
**Supersedes:** nothing.

---

## 1. The problem, accurately stated

Shelf tracks manga, manhwa, manhua **and** anime. The initial impression was that the app speaks
about reading everywhere. It does not — most of it is already type-aware:

- `statusLabel(statusKey, typeKey)` in `src/lib/types.js` returns `animeLabel` for anime, so the
  detail modal, entry modal, cover cards, list rows and status menu already say *Watching* and
  *Plan to Watch*.
- `unitNoun(typeKey, plural)` and `progressVerb(typeKey)` give *episodes* / *Watching* where units
  are named — `ListRow` and `HeroResult` both use them.
- `StatsDashboard` already ships **two separate tiles**, "Chapters read" and "Episodes watched".

The gap is structural rather than careless. Anything showing **one** entry knows its `typeKey` and
can ask. Anything showing **many at once** — the masthead counter, the status filter pills, section
headings, empty states — cannot, and had to commit to a single word. Whoever wrote those chose
*volume* and *Reading*. English offers no verb covering both reading and watching, so there was no
obviously right answer to reach for.

## 2. Decision

**Aggregate UI speaks neutrally, and consistently.** It does not adapt to the active type filter or
to what the shelf mostly contains: a label that changes when you add a title, or that jumps when you
filter, costs more in predictability than it gains in warmth.

**The neutral noun is "title", not "volume".** This adopts a word the app already uses rather than
inventing one — `EmptyState` says "Mark a few **titles** as planned", and `StatsDashboard`'s first
tile carries `sub="titles"`. *Volume* was the outlier.

## 3. The changes — complete list

| File | Before | After |
|---|---|---|
| `src/components/Navbar.jsx:49` | `{count} volume(s)` | `{count} title(s)` |
| `src/components/library/StatusPills.jsx:7` | `CURRENT: 'Reading'` | `CURRENT: 'In progress'` |
| `src/components/library/ContinueShelf.jsx:56` | `label="Still reading"` | `label="Continue"` |
| `src/components/library/EmptyState.jsx:10` | `'No volumes match'` | `'No titles match'` |
| `src/components/account/MergeDialog.jsx:33` | "has volumes that" | "has titles that" |
| `src/components/CommandPalette.jsx:85` | `"Find a volume, or jump somewhere…"` | `"Find a title, or jump somewhere…"` |
| `src/components/stats/StatsDashboard.jsx:109` | `label="Most-read genres"` | `label="Top genres"` |

`CURRENT: 'In progress'` completes a rule the file already stated. Its own comment reads *"The shelf
mixes read and watched media, so these tabs use combined labels"* — and four of the five labels
(`Planned`, `Finished`, `On hold`, `Dropped`) already obeyed it. One did not.

`Continue` matches the component's own name, `ContinueShelf`.

## 4. Deliberately unchanged

**Code comments that say "volume".** `CoverCard.jsx:99`, `LibraryGrid.jsx:115`,
`SlotMachine.jsx:45` and `CommandPalette.jsx:20-22` describe the *visual metaphor* — a tankōbon, the
paper band around a spine, a book being pulled out of the page. That metaphor is deliberate and
stays. Only language addressed **to the user** becomes neutral.

**No helper module for the word "title".** Four static strings in four files do not justify a shared
constant; that would be ceremony, not abstraction.

**The type-aware helpers.** `statusLabel`, `progressVerb` and `unitNoun` are correct and untouched.

## 5. Testing

There is **no logic change** — seven string literals, no new branch, no new function. The project
tests pure functions only, and this creates none, so no unit test is possible or appropriate.

Verification is visual, against a shelf holding both a manga and an anime entry:

1. each of the seven sites shows the new wording;
2. as a counter-check, an **anime** entry's detail modal still says *Watching* / *Plan to Watch* /
   *episodes*, proving the type-aware paths were not disturbed;
3. `npm run build` succeeds and the existing suite stays green.

## 6. Why this ships without a task plan

Seven literals with no branching. A multi-task plan with per-task review earns its cost by verifying
*behaviour*; here there is no behaviour to verify beyond "the right word is on screen", which one
visual pass settles. Recorded so the deviation from the usual process is a decision, not a lapse.
