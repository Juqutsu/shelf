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
