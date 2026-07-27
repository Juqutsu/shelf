# Smart status transitions and a live entry sheet — Design

**Date:** 2026-07-27
**Status:** Approved
**Supersedes:** nothing.

---

## 1. The problem, accurately stated

Two defects, related only in that both make the shelf show something that is no longer true.

**Status does not follow progress.** A title sitting at 5 of 12 episodes is not "Plan to Watch"
any more, but the shelf still says so. Half the machinery already exists in the `SET_PROGRESS`
case of the library reducer: reaching `totalUnits` sets `COMPLETED`, and nudging a completed
title back below its total returns it to `CURRENT`. Both halves are gated on the
`completeOnLastUnit` preference. What has never existed is the transition *out* of `PLANNING`.
Starting a title is the single most common thing a tracker does, and it is the one thing the
automation does not notice.

**The entry sheet is a frozen snapshot.** `App` stores the opened entry as an *object* in React
state (`openEntry`), not as an id. `EntryModal` therefore renders a copy that was correct at the
moment the sheet opened and never again. Scoring a title dispatches to the store, the store
updates, localStorage updates — and the sheet keeps painting the old value. The score buttons
stay unfilled until the sheet is closed and reopened.

This is worth stating precisely because the visible symptom is narrower than the defect: score is
merely the most obvious casualty. Progress, status, the progress bar and the header ink band are
all read from the same stale copy, and a sync arriving from another device is invisible to the
open sheet for the same reason.

---

## 2. Decisions

| Question | Decision |
|---|---|
| Which transitions fire on progress? | The new one is `PLANNING → CURRENT`, and it is restricted to `PLANNING`: `PAUSED` and `DROPPED` are never *started* automatically. The existing completion rule is not restricted by status and keeps working as it does today. |
| Does it run backwards? | No. Counting down to 0 does not return a title to Plan-to-X. The existing `COMPLETED → CURRENT` correction stays, because that is fixing a mistake rather than undoing a decision. |
| One preference or two? | One. The existing `completeOnLastUnit` key governs every automatic transition. |
| How is the change announced? | Not announced. The status ink cross-fades where it is already drawn; no toast, no undo affordance. |
| Where does the rule live? | A pure function in its own module, called by the reducer. |
| How is the sheet made live? | `App` holds an id; the sheet looks the entry up in the store on every render. |

`PAUSED` and `DROPPED` are excluded from the start rule deliberately. Both are states a person
chose on purpose, and overriding a deliberate choice because of a `+1` would be the app
second-guessing its user. `PLANNING`, by contrast, is a state that a person leaves by acting — the
act *is* the signal.

They are **not** excluded from the completion rule, and that asymmetry is intentional. Reaching
the last episode of a show you had dropped means you finished it; there is nothing left to be
paused or dropped from. This is also what the app does today, so restricting it would be a
behaviour change nobody asked for.

---

## 3. The rule

New module `src/lib/statusRules.js`, exporting one function:

```js
nextStatus(entry, progress, auto) → statusKey
```

No React, no store, no storage access. It takes a state and returns a status. Evaluated in order:

| # | Condition | Result |
|---|---|---|
| 0 | `auto === false` | `entry.status` — automation off entirely |
| 1 | `entry.totalUnits` known **and** `progress >= entry.totalUnits` | `COMPLETED` |
| 2 | `entry.status === 'COMPLETED'` **and** `progress < entry.totalUnits` | `CURRENT` |
| 3 | `entry.status === 'PLANNING'` **and** `progress > 0` | `CURRENT` |
| 4 | otherwise | `entry.status` |

Ordering is load-bearing. Rule 1 sits above rule 3 so that "Mark finished" on a Plan-to-Watch
title lands on `COMPLETED` directly, rather than passing through `CURRENT`.

With an unknown total (an ongoing manga, `totalUnits: null`) rules 1 and 2 cannot fire — the
comparisons against `null` are false for every non-negative progress, which is the existing
behaviour and is preserved. Rule 3 still fires, so starting an ongoing series works.

`progress` is the already-clamped value the reducer computed, not raw user input.

---

## 4. Where the rule is applied

Only in the `SET_PROGRESS` case of the reducer in `src/context/LibraryContext.jsx`. The roughly
fourteen lines of inline status logic there collapse into one call to `nextStatus`.

`SET_STATUS` is not touched. An explicit choice always wins, and it wins until the next progress
change. Setting a title at 5/12 back to "Plan to Watch" by hand leaves it there — the app does not
re-correct it afterwards. Automation reacts to actions; it does not audit state.

`ADD` is not touched either. It already fills progress to the total when a title is added straight
as Completed.

Because every progress control in the app — `ListRow`, `CoverCard`, `EntryModal`,
`CommandPalette`, `HeroResult` — routes through `updateProgress`, all of them inherit the rule
without any change of their own. This is the whole reason the rule belongs in the reducer rather
than in a component.

---

## 5. The preference

The stored key `completeOnLastUnit` stays exactly as it is. Renaming it would silently reset the
preference on every device that already has one, and prefs deliberately do not sync
(`src/lib/prefs.js`), so there would be nothing to restore it from.

Only the copy in `src/components/settings/SettingsView.jsx` changes, so the label describes what
the setting now actually does:

- **Label:** `Track status automatically`
- **Description:** `Starting a title moves it out of Plan to Read/Watch, and reaching the last chapter or episode marks it Completed.`

---

## 6. The live entry sheet

| Location | Change |
|---|---|
| `src/App.jsx` | `openEntry` (object) becomes `openEntryId` (id) |
| `src/App.jsx` | `<EntryModal entryId={openEntryId} onClose={…} />` |
| `src/components/library/EntryModal.jsx` | Takes `entryId`; resolves `const entry = getEntry(entryId)` from `useLibrary()` |
| `src/components/library/EntryModal.jsx` | `entry === null` closes the sheet instead of rendering an empty one |
| `src/components/CommandPalette.jsx` | `onOpenEntry(entry)` becomes `onOpenEntry(entry.id)` |

The null case is real rather than defensive: a pull from another device can tombstone the entry
while its sheet is open. It must close via an effect, not by calling `onClose()` during render —
a render-phase call to a parent's setter is a React error, and it is the kind of thing that looks
fine until the sheet is closed by a sync rather than by a click.

One detail that becomes a bug if missed. The sheet now re-renders on every store change, so the
notes draft must not be reset by those renders. The existing effect is keyed on `[entry?.id]`
rather than `[entry]`, which is already correct — it must stay that way, and the reason is worth a
comment, because keying it on the entry object would wipe whatever the user is typing on every
keystroke elsewhere in the app.

`DetailModal` needs no change; it already resolves through `getEntry`.

---

## 7. The visible change

Status colour is drawn everywhere from `statusInk()`, which resolves to a `--st-*` CSS variable
(`src/lib/types.js`). Giving the colour-carrying elements a colour transition is therefore enough
to make an automatic status change read as a second ink pass rather than a snap:

- the ribbon in `ListRow` and `CoverCard`
- the status pill (`StatusMenu`)
- the progress bar fill (`ProgressBar`)
- the header ink band in `EntryModal`

Exact duration and easing are an implementation-plan decision, taken with the frontend-design
skill, in keeping with the Riso print direction rather than as a generic UI ease.

**Reduced motion.** `src/index.css` already neutralises every transition under
`prefers-reduced-motion: reduce`, so the OS-level setting is covered for free.

The app's *own* "Reduce motion: always" preference is not. It feeds `MotionConfig`
(`src/context/PreferencesContext.jsx`), which governs framer-motion and nothing else; CSS
transitions run regardless. Closing that gap is in scope for this work because this work is what
adds the transition: the `<html>` element gains a `data-reduce-motion` attribute driven by
`prefs.reduceMotion`, and the existing reduced-motion CSS block gains a matching selector.

---

## 8. Deliberately unchanged

- `PAUSED` and `DROPPED` are never *started* automatically and never downgraded. Reaching the
  total still completes them, exactly as it does today.
- No downgrade to `PLANNING` under any circumstance.
- No toast, no undo, no confirmation on an automatic transition.
- The `completeOnLastUnit` storage key, and the fact that preferences do not sync.
- `SET_STATUS`, `ADD`, and the sync merge rules.

---

## 9. Testing

`src/lib/statusRules.test.js` — table-driven over the rule table in section 3, one case per row,
including `auto: false`, the unknown-total entry, and the "Mark finished from Plan-to-Watch"
ordering case. The function is pure, so these are the cheap tests and they carry most of the
risk.

`src/context/LibraryContext.test.js` — extended with `SET_PROGRESS` integration cases:
`PLANNING → CURRENT` on first progress, and `autoComplete: false` leaving status untouched.

The modal fix has no automated coverage, and this is a stated gap rather than an oversight:
`@testing-library/react` is not a dependency (the project has `vitest` and `jsdom` only), so
covering it means taking on a dependency. Instead it is verified in a browser with Playwright —
open a sheet, click a score, confirm the fill appears without reopening; change progress on a
Plan-to-Watch title and confirm the status pill in the still-open sheet changes.

---

## 10. Why this needs an implementation plan

Small in diff, but it spans a new pure module, a reducer change, a prop-shape change across three
components, a settings copy change, and a CSS/preferences change — with a real ordering
constraint (the rule and its tests land before the reducer starts calling it). It goes through
`writing-plans`.
