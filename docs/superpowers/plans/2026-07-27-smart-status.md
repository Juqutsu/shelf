# Smart Status Transitions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Progress carries status with it — starting a title leaves Plan to Read/Watch, finishing it marks Completed — and the entry sheet reflects every change the moment it happens instead of at the next reopen.

**Architecture:** The transition rules move into one pure function (`src/lib/statusRules.js`) that the library reducer calls from its `SET_PROGRESS` case, so all five progress controls in the app inherit the behaviour without knowing about it. The entry sheet stops holding a snapshot object and resolves its entry from the store by id on every render. The status change announces itself only through a 500 ms colour transition on the elements that already carry status ink.

**Tech Stack:** React 18, Vite, Tailwind, Radix, framer-motion, Vitest (no `@testing-library/react` — see Task 5).

**Spec:** `docs/superpowers/specs/2026-07-27-smart-status-design.md`

## Global Constraints

- Statuses are the five keys in `src/lib/types.js`: `CURRENT`, `PLANNING`, `COMPLETED`, `PAUSED`, `DROPPED`. Never introduce a sixth.
- The stored preference key stays `completeOnLastUnit`. Only its user-facing label and description change. Renaming the key resets it on every device — prefs do not sync.
- No toast, no undo affordance, no confirmation on an automatic status change.
- The *start* rule (leaving `PLANNING`) applies to `PLANNING` only. `PAUSED` and `DROPPED` are never started or downgraded automatically. The *completion* rule applies to every status — that is existing shipped behaviour and stays.
- Nothing ever moves a title back to `PLANNING`.
- `SET_STATUS` and `ADD` are not modified.
- Visual direction is Tankōbon / Riso print: square corners, hairline rules, no glassmorphism, no glows, no pill shapes, no gradient accents. The obi band and cover tilt stay the loudest elements — this feature adds no new signature element.
- Reduced motion must be honoured, both the OS setting and the app's own `reduceMotion: 'always'` preference.
- Commit after every task. Never use `--no-verify`.

---

### Task 1: The status rule

A pure function, no React and no store, so the behaviour can be pinned down completely before anything calls it.

**Files:**
- Create: `src/lib/statusRules.js`
- Test: `src/lib/statusRules.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `nextStatus(entry, progress, auto = true) → string`. `entry` needs only `.status` (a status key) and `.totalUnits` (a positive number or `null`). `progress` is a non-negative integer, already clamped. `auto` is a boolean. Returns a status key. Task 2 is the only caller.

- [ ] **Step 1: Write the failing test**

Create `src/lib/statusRules.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { nextStatus } from './statusRules.js'

// Only the two fields the rule reads. Anything else would be noise.
const entry = (status, totalUnits = 12) => ({ status, totalUnits })

describe('nextStatus', () => {
  it('changes nothing when automation is off', () => {
    expect(nextStatus(entry('PLANNING'), 5, false)).toBe('PLANNING')
    expect(nextStatus(entry('CURRENT'), 12, false)).toBe('CURRENT')
    expect(nextStatus(entry('COMPLETED'), 0, false)).toBe('COMPLETED')
  })

  it('starts a planned title on its first unit', () => {
    expect(nextStatus(entry('PLANNING'), 1)).toBe('CURRENT')
  })

  it('leaves a planned title planned at zero progress', () => {
    expect(nextStatus(entry('PLANNING'), 0)).toBe('PLANNING')
  })

  it('completes a title on its last unit', () => {
    expect(nextStatus(entry('CURRENT'), 12)).toBe('COMPLETED')
  })

  it('completes a planned title marked finished in one go, without stopping at CURRENT', () => {
    expect(nextStatus(entry('PLANNING'), 12)).toBe('COMPLETED')
  })

  it('returns a completed title to CURRENT when progress drops below the total', () => {
    expect(nextStatus(entry('COMPLETED'), 11)).toBe('CURRENT')
  })

  it('never downgrades a started title back to PLANNING', () => {
    expect(nextStatus(entry('CURRENT'), 0)).toBe('CURRENT')
  })

  it('leaves On Hold and Dropped alone mid-run, in both directions', () => {
    expect(nextStatus(entry('PAUSED'), 5)).toBe('PAUSED')
    expect(nextStatus(entry('DROPPED'), 5)).toBe('DROPPED')
    expect(nextStatus(entry('PAUSED'), 0)).toBe('PAUSED')
    expect(nextStatus(entry('DROPPED'), 0)).toBe('DROPPED')
  })

  it('still completes On Hold and Dropped titles at the total', () => {
    // Watching the last episode of something you dropped means you finished it.
    // This is the behaviour the app already had; the start rule is what is new.
    expect(nextStatus(entry('PAUSED'), 12)).toBe('COMPLETED')
    expect(nextStatus(entry('DROPPED'), 12)).toBe('COMPLETED')
  })

  it('starts an ongoing series whose total is unknown', () => {
    expect(nextStatus(entry('PLANNING', null), 1)).toBe('CURRENT')
  })

  it('never completes a series whose total is unknown', () => {
    expect(nextStatus(entry('CURRENT', null), 999)).toBe('CURRENT')
  })

  it('leaves a completed series with an unknown total completed', () => {
    expect(nextStatus(entry('COMPLETED', null), 3)).toBe('COMPLETED')
  })

  it('treats a zero total as unknown rather than as instantly finished', () => {
    expect(nextStatus(entry('PLANNING', 0), 0)).toBe('PLANNING')
    expect(nextStatus(entry('CURRENT', 0), 0)).toBe('CURRENT')
  })
})
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npm test -- statusRules`
Expected: FAIL — the module does not exist yet (`Failed to resolve import "./statusRules.js"`).

- [ ] **Step 3: Write the implementation**

Create `src/lib/statusRules.js`:

```js
// ---------------------------------------------------------------------------
// The rules that let progress carry the status along with it.
//
// Pure on purpose. Every progress control in the app — the list row, the cover
// card, the entry sheet, the command palette, the randomizer result — goes
// through the library reducer, so this is the single place the behaviour is
// defined, and it can be pinned down without a store or a render.
// ---------------------------------------------------------------------------

/**
 * The status an entry should hold once its progress becomes `progress`.
 *
 * Order matters. Completion is checked before the start rule so that marking a
 * Plan-to-Watch title finished lands on COMPLETED directly instead of passing
 * through CURRENT on the way.
 *
 * There is no rule that moves anything back to PLANNING, and no rule that
 * starts a PAUSED or DROPPED title: both of those are states somebody chose on
 * purpose, and a single +1 is not enough evidence to overrule a choice. The
 * completion rule is deliberately not restricted that way — reaching the last
 * episode of something you had dropped means you finished it.
 *
 * @param entry     the entry as it stands now, before the progress change
 * @param progress  the new progress, already clamped by the caller
 * @param auto      false switches every rule off — the user turned automation off
 * @returns the status key to store
 */
export function nextStatus(entry, progress, auto = true) {
  if (!auto) return entry.status

  const total = entry.totalUnits

  // Finished. `total` is falsy for an ongoing series, where there is no last
  // unit to reach.
  if (total && progress >= total) return 'COMPLETED'

  // Correction: a completed title nudged back below its total is being re-read,
  // or was completed by a misclick.
  if (entry.status === 'COMPLETED' && total && progress < total) return 'CURRENT'

  // Started. Leaving Plan to Read/Watch is what a first unit means.
  if (entry.status === 'PLANNING' && progress > 0) return 'CURRENT'

  return entry.status
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `npm test -- statusRules`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/statusRules.js src/lib/statusRules.test.js
git commit -m "feat(status): add the rule that lets progress carry status"
```

---

### Task 2: Wire the rule into the reducer, and tell the truth in Settings

The reducer's inline status logic is replaced by the call. The preference now governs two rules rather than one, so its label has to say so.

**Files:**
- Modify: `src/context/LibraryContext.jsx:16` (import), `src/context/LibraryContext.jsx:103-119` (`SET_PROGRESS`)
- Modify: `src/components/settings/SettingsView.jsx:184-186`
- Test: `src/context/LibraryContext.test.js`

**Interfaces:**
- Consumes: `nextStatus(entry, progress, auto)` from Task 1.
- Produces: no new exports. `SET_PROGRESS` continues to accept `{ type, id, progress, autoComplete }`, where `autoComplete` is passed straight through as the rule's `auto` argument and an absent `autoComplete` still means "on".

- [ ] **Step 1: Write the failing tests**

Append to `src/context/LibraryContext.test.js`. Note the local helper — the existing `shelf()` at the top of the file builds `CURRENT` entries with no `totalUnits`, which is the wrong shape for these:

```js
// The existing `shelf()` helper builds a CURRENT entry with no total, so these
// cases need to state their own status, progress and total.
const shelfWith = (fields) => ({
  version: 2,
  entries: { '1': { ...entry(1), ...fields } },
  tombstones: {},
  cursor: null,
  userId: null,
})

describe('SET_PROGRESS', () => {
  it('moves a planned title to CURRENT on its first unit', () => {
    const next = reducer(shelfWith({ status: 'PLANNING', progress: 0, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 1,
    })
    expect(next.entries['1'].status).toBe('CURRENT')
    expect(next.entries['1'].progress).toBe(1)
  })

  it('leaves the status alone when automation is switched off', () => {
    const next = reducer(shelfWith({ status: 'PLANNING', progress: 0, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 1,
      autoComplete: false,
    })
    expect(next.entries['1'].status).toBe('PLANNING')
    expect(next.entries['1'].progress).toBe(1)
  })

  it('completes a title that reaches its total', () => {
    const next = reducer(shelfWith({ status: 'CURRENT', progress: 11, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 12,
    })
    expect(next.entries['1'].status).toBe('COMPLETED')
  })

  it('clamps past the total first, so an overshoot still completes', () => {
    // Proves the rule is handed the clamped value, not the raw input.
    const next = reducer(shelfWith({ status: 'CURRENT', progress: 5, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 99,
    })
    expect(next.entries['1'].progress).toBe(12)
    expect(next.entries['1'].status).toBe('COMPLETED')
  })

  it('returns a completed title to CURRENT when it is nudged back', () => {
    const next = reducer(shelfWith({ status: 'COMPLETED', progress: 12, totalUnits: 12 }), {
      type: 'SET_PROGRESS',
      id: '1',
      progress: 11,
    })
    expect(next.entries['1'].status).toBe('CURRENT')
  })

  it('is a no-op for an id that is not on the shelf', () => {
    const before = shelfWith({ status: 'PLANNING', progress: 0, totalUnits: 12 })
    expect(reducer(before, { type: 'SET_PROGRESS', id: 'nope', progress: 3 })).toBe(before)
  })
})
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npm test -- LibraryContext`
Expected: FAIL — "moves a planned title to CURRENT on its first unit" gets `'PLANNING'`, because no start rule exists yet. The completion and clamp cases already pass against the current inline logic; that is fine and expected.

- [ ] **Step 3: Add the import**

In `src/context/LibraryContext.jsx`, directly below the existing `types.js` import on line 16:

```js
import { deriveType, bestTitle } from '../lib/types.js'
import { nextStatus } from '../lib/statusRules.js'
```

- [ ] **Step 4: Replace the SET_PROGRESS case**

Replace the whole `case 'SET_PROGRESS'` block (lines 103–119) with:

```js
    case 'SET_PROGRESS': {
      const entry = state.entries[action.id]
      if (!entry) return state
      const progress = clampProgress(action.progress, entry.totalUnits)
      // The rules live in statusRules.js so that every progress control in the
      // app inherits them from here. `autoComplete` is the user's preference;
      // an absent flag means on.
      const status = nextStatus(entry, progress, action.autoComplete !== false)
      return patch(state, action.id, { progress, status, updatedAt: now() })
    }
```

- [ ] **Step 5: Run the tests and confirm they pass**

Run: `npm test -- LibraryContext`
Expected: PASS — all six `SET_PROGRESS` cases plus the five existing `CLEAR_SHELF` cases.

- [ ] **Step 6: Update the Settings copy**

In `src/components/settings/SettingsView.jsx`, replace the label and description on lines 185–186:

```jsx
            label="Track status automatically"
            description="Starting a title moves it out of Plan to Read/Watch, and reaching the last chapter or episode marks it Completed."
```

Leave `prefs.completeOnLastUnit` and `setPref('completeOnLastUnit', v)` on lines 189–190 untouched — the stored key does not change.

- [ ] **Step 7: Run the whole suite**

Run: `npm test`
Expected: PASS, no regressions in the sync, storage or prefs suites.

- [ ] **Step 8: Commit**

```bash
git add src/context/LibraryContext.jsx src/context/LibraryContext.test.js src/components/settings/SettingsView.jsx
git commit -m "feat(status): start a title when its first unit is logged"
```

---

### Task 3: A live entry sheet

`App` holds an id instead of an entry object, and the sheet resolves the entry from the store. This is what makes the score fill in without a reopen.

**Files:**
- Modify: `src/App.jsx:17-21` (comment), `src/App.jsx:25`, `src/App.jsx:30-34` (new handler), `src/App.jsx:52-53`, `src/App.jsx:71`, `src/App.jsx:82`
- Modify: `src/components/library/EntryModal.jsx:21-30`

**Interfaces:**
- Consumes: `getEntry(id)` from `useLibrary()`, which returns the entry or `null`.
- Produces: `EntryModal` now takes `{ entryId, onClose }` instead of `{ entry, onClose }`. Nothing else consumes it.

**Note — this deviates from the spec, deliberately.** The spec proposed changing `CommandPalette` to hand over `entry.id`. Adapting once inside `App` is better: `ContinueShelf`, `LibraryGrid` and `CommandPalette` all call their open callback with the entry object, and all three are correct to do so. The defect was never that children pass objects; it was that `App` *stored* one. Fixing it at the storage boundary leaves those three files untouched.

- [ ] **Step 1: Rename the state and add the adapter in App.jsx**

Replace line 25:

```jsx
  const [openEntryId, setOpenEntryId] = useState(null)
```

Add below `goSearch` (after line 34):

```jsx
  // The sheet is opened with an entry but only its id is kept. Holding the
  // object would freeze the sheet at the moment it opened: the store would move
  // on and the sheet would keep painting the copy it was handed.
  const openSheet = (entry) => setOpenEntryId(entry.id)
```

Update the file's header comment on lines 19–20:

```jsx
 *   • `detailMedia` — a search result being previewed (DetailModal)
 *   • `openEntryId` — the id of the shelved volume being edited (EntryModal)
```

- [ ] **Step 2: Point every caller at the adapter**

Line 52: `<ContinueShelf onOpen={openSheet} />`

Line 53: `<LibraryGrid onOpenEntry={openSheet} onGoSearch={() => goSearch()} />`

Line 71 (inside `<CommandPalette>`): `onOpenEntry={openSheet}`

Line 82:

```jsx
          {openEntryId && <EntryModal entryId={openEntryId} onClose={() => setOpenEntryId(null)} />}
```

- [ ] **Step 3: Resolve the entry from the store in EntryModal.jsx**

Replace lines 21–30 (the signature through `const ink = …`):

```jsx
export function EntryModal({ entryId, onClose }) {
  const { getEntry, updateProgress, setStatus, setScore, setNotes, removeEntry } = useLibrary()
  const toast = useToast()
  // Read through the store on every render rather than taking a prop: the sheet
  // has to show a score the moment it is clicked, and a status the moment the
  // shelf reclassifies the title under it.
  const entry = getEntry(entryId)
  const [notesDraft, setNotesDraft] = useState(entry?.notes || '')

  // Keyed on the id, never on the entry object. The sheet now re-renders on
  // every store change, and keying this on `entry` would wipe whatever is being
  // typed the moment anything else on the shelf moves.
  useEffect(() => setNotesDraft(entry?.notes || ''), [entryId])

  // The entry can vanish under an open sheet — a pull from another device can
  // tombstone it. This has to close in an effect: calling a parent's setter
  // during render is a React error.
  useEffect(() => {
    if (!entry) onClose()
  }, [entry, onClose])

  if (!entry) return null

  const ink = statusInk(entry.status)
```

Everything from `const total = entry.totalUnits` onwards is unchanged.

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`

Open a shelved title's sheet and check all four:
1. Click a score — the buttons up to it fill blue immediately, without closing the sheet.
2. Click the same score again — it clears immediately.
3. On a Plan to Watch title, press `+` — the status pill in the sheet header changes to Watching, and the header ink band changes colour.
4. Press "Mark finished" — the pill reads Completed and the progress bar fills.

Expected: all four visible without reopening the sheet. (No colour transition yet — that is Task 4. Right now the colours snap.)

- [ ] **Step 5: Run the suite and build**

Run: `npm test && npm run build`
Expected: tests PASS, build succeeds with no unresolved-import or unused-variable errors.

- [ ] **Step 6: Commit**

```bash
git add src/App.jsx src/components/library/EntryModal.jsx
git commit -m "fix(sheet): read the open entry from the store instead of a snapshot"
```

---

### Task 4: Let the ink change be seen

An automatic status change gets no toast, so the colour is its only announcement. It has to be noticeable without being loud.

**Duration and curve are not arbitrary:** 500 ms `ease-out` is exactly what `ProgressBar` already uses for its width. On an auto-complete the bar filling and the ink changing then resolve as a single gesture rather than two overlapping ones. `ease-out` is also the honest curve for ink — fast arrival, slow settle.

**No new signature element.** The recorded visual direction says the obi band and cover tilt stay the loudest things on screen. A wipe or a flash here would compete with them, so this task adds a colour transition and nothing else.

**Files:**
- Modify: `src/index.css` (utilities layer, and the reduced-motion block around line 152)
- Modify: `src/context/PreferencesContext.jsx` (after the theme effect on lines 43–45)
- Modify: `src/components/ui/StatusRibbon.jsx:11-14`, `src/components/ui/StatusRibbon.jsx:25-32`
- Modify: `src/components/ui/ProgressBar.jsx:36-39`
- Modify: `src/components/library/ListRow.jsx:38`, `src/components/library/ListRow.jsx:57-60`
- Modify: `src/components/library/CoverCard.jsx:107-110`, `src/components/library/CoverCard.jsx:117-120`
- Modify: `src/components/library/EntryModal.jsx:62`

**Interfaces:**
- Consumes: `entryId` prop shape from Task 3 (EntryModal is edited again here).
- Produces: a CSS utility class `.ink-shift`, and a `data-reduce-motion` attribute on `<html>` whose value is the `reduceMotion` preference (`'system'` or `'always'`).

- [ ] **Step 1: Add the utility class**

In `src/index.css`, inside the existing `@layer utilities { … }` block (it starts around line 167), add:

```css
  /* An automatic status change gets no toast, so the ink is the only
     announcement it receives — it has to be seen, not merely be correct.
     500ms ease-out is the same transition ProgressBar uses for its width, so
     on an auto-complete the bar filling and the ink changing read as one
     gesture instead of two. */
  .ink-shift {
    transition:
      background-color 500ms ease-out,
      color 500ms ease-out;
  }
```

Apply it only to elements that have no `transition` of their own — the two progress fills are handled separately in Step 3, because a second `transition` shorthand there would silently cancel their width animation.

- [ ] **Step 2: Apply it to the plain ink elements**

`src/components/ui/StatusRibbon.jsx` — the chip (line 12) and the ribbon (line 27). This one edit covers the status pill, the dropdown items and the detail sheet, because all of them render `StatusDot`:

```jsx
      className={cn('ink-shift inline-block h-2 w-2 shrink-0', className)}
```

```jsx
      className={cn('ink-shift absolute -top-1.5 right-4 z-20 h-9 w-2.5', className)}
```

`src/components/library/ListRow.jsx` — the left bar (line 38):

```jsx
      <span aria-hidden className="ink-shift absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: ink }} />
```

and the status caption (line 58):

```jsx
            className="fs-narrow ink-shift text-[10px] font-bold uppercase tracking-[0.12em]"
```

`src/components/library/CoverCard.jsx` — the obi's status caption (line 108):

```jsx
                className="fs-narrow ink-shift shrink-0 text-[9px] font-bold uppercase leading-none tracking-[0.14em]"
```

`src/components/library/EntryModal.jsx` — the header ink band (line 62):

```jsx
              <span aria-hidden className="ink-shift absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: ink }} />
```

- [ ] **Step 3: Extend the two progress fills instead of adding the class**

Both already animate their width. Widen the existing `transition-[width]` to include the colour, keeping the duration and curve they already have — do **not** add `.ink-shift` here.

`src/components/ui/ProgressBar.jsx` line 37:

```jsx
        className="h-full transition-[width,background-color] duration-500 ease-out"
```

`src/components/library/CoverCard.jsx` line 118:

```jsx
                  className="h-full transition-[width,background-color] duration-500 ease-out"
```

- [ ] **Step 4: Close the reduced-motion gap**

`src/index.css` already neutralises transitions under the OS query, but the app's own "Reduce motion: always" setting only reaches framer-motion. Add the app setting to `<html>` in `src/context/PreferencesContext.jsx`, directly after the theme effect on lines 43–45:

```jsx
  // The reduced-motion CSS in index.css keys off the OS query. MotionConfig
  // below only governs framer-motion, so without this attribute the app's own
  // "always" setting would leave every CSS transition running.
  useEffect(() => {
    document.documentElement.dataset.reduceMotion = prefs.reduceMotion
  }, [prefs.reduceMotion])
```

Then in `src/index.css`, immediately after the existing `@media (prefers-reduced-motion: reduce)` block (it closes on line 161), add:

```css
  /* The app's own setting, which may only ever reinforce the OS one — see the
     MotionConfig note in PreferencesContext. */
  :root[data-reduce-motion='always'] *,
  :root[data-reduce-motion='always'] *::before,
  :root[data-reduce-motion='always'] *::after {
    transition-duration: 0.001ms !important;
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    scroll-behavior: auto !important;
  }
```

- [ ] **Step 5: Verify in the browser**

Run: `npm run dev`

1. On a Plan to Watch title in list view, press `+`. The left bar, the status caption and the progress rule should cross-fade from blue to pink over about half a second, together.
2. Do the same in grid view — the obi caption and its rule should behave identically.
3. In Settings, set "Reduce motion" to "Always", then repeat step 1. The colour should now snap with no transition.
4. Set it back to "System".

- [ ] **Step 6: Note the one place that snaps**

For a series with no known total, the progress rule is a repeating gradient (`ProgressBar.jsx:20`, `CoverCard.jsx:128`). CSS cannot interpolate a gradient, so that 3 px dashed rule snaps to the new colour while everything around it fades. This is accepted, not overlooked: an unknown-total series can only ever hit the start rule (completion needs a total), so it happens once in a title's life on a 3 px element. Add the reason as a comment above the broken-rule branch in `src/components/ui/ProgressBar.jsx`:

```jsx
      // No .ink-shift here: CSS cannot interpolate a gradient, so this rule
      // snaps to a new status colour while the rest of the row fades. Only an
      // unknown-total series draws it, and only the start rule can ever fire
      // for one, so it is a single snap on 3px of dashes.
```

- [ ] **Step 7: Run the suite and build**

Run: `npm test && npm run build`
Expected: tests PASS, build succeeds.

- [ ] **Step 8: Commit**

```bash
git add src/index.css src/context/PreferencesContext.jsx src/components/ui/StatusRibbon.jsx src/components/ui/ProgressBar.jsx src/components/library/ListRow.jsx src/components/library/CoverCard.jsx src/components/library/EntryModal.jsx
git commit -m "feat(status): let an automatic status change be seen as an ink shift"
```

---

### Task 5: End-to-end verification

The entry sheet has no automated coverage — `@testing-library/react` is not a dependency and taking one on for this is not worth it. That makes a real browser pass part of the work rather than a nicety.

**Files:**
- No source changes. If this task finds a defect, fix it here and note what changed.

**Interfaces:**
- Consumes: everything from Tasks 1–4.
- Produces: nothing.

- [ ] **Step 1: Full suite and build**

Run: `npm test && npm run build`
Expected: every suite PASS, build succeeds. Record the actual test count in the commit or the report — do not claim green without reading the output.

- [ ] **Step 2: Drive the app**

Run: `npm run dev`, then walk this exact sequence with Playwright or by hand at `http://localhost:5173`:

| # | Action | Expected |
|---|---|---|
| 1 | Shelve a title as Plan to Watch | Appears under Plan, blue ink |
| 2 | Press `+` once in list view | Ink cross-fades to pink; caption reads Watching; the title moves out of the Plan tab |
| 3 | Open its sheet, click score 8 | Buttons 1–8 fill blue instantly, sheet stays open |
| 4 | Click score 8 again | All ten clear instantly |
| 5 | In the sheet, press "Mark finished" | Pill reads Completed; bar fills; header band turns green — all without reopening |
| 6 | Press `−` once | Pill returns to Watching, band back to pink |
| 7 | Settings → "Track status automatically" → Off | Label and description read as in Task 2 Step 6 |
| 8 | Repeat step 2 on another Plan to Watch title | Progress increments; status stays Plan to Watch |
| 9 | Settings → back On | — |
| 10 | Set a title at 5/12 to Plan to Watch by hand | It stays Plan to Watch — no automatic re-correction |
| 11 | Open a sheet, then delete that entry from another tab or device | Sheet closes on its own, no blank sheet, no console error |

- [ ] **Step 3: Check the console**

Expected: no React warnings, in particular no "Cannot update a component while rendering a different component" — that would mean the close-on-null landed in render instead of an effect.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix(status): <what the verification pass actually found>"
```

Skip this step if nothing needed fixing. Do not create an empty commit.

---

## Self-review notes

- **Spec coverage.** Spec §3 → Task 1. §4 → Task 2 steps 3–5. §5 → Task 2 step 6. §6 → Task 3. §7 → Task 4. §9 → Tasks 1, 2 and 5.
- **One spec correction, carried into this plan.** Spec §2 and §8 state that `PAUSED` and `DROPPED` are never touched automatically, which contradicts the rule table in §3: the completion rule has no status restriction and fires for them too. The rule table is right and the blanket statements were too broad. The completion rule applying to every status is existing shipped behaviour (`LibraryContext.jsx:114` today), so restricting it would be a behaviour change nobody asked for. Task 1 keeps it universal and tests it explicitly. The spec's §2 and §8 need the same correction.
- **Deviation from the spec in Task 3**, stated in the task: adapt once in `App` rather than changing `CommandPalette`, which leaves three call sites untouched.
- **Type consistency.** `nextStatus(entry, progress, auto)` is defined in Task 1 and called with exactly that arity in Task 2. `entryId` is introduced in Task 3 and reused in Task 4. `.ink-shift` is defined in Task 4 step 1 before every use.
