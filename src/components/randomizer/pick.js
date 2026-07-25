// ---------------------------------------------------------------------------
// Selection logic for the "Pick for me" randomizer.
//
// `candidatePool` narrows the library to eligible titles (Plan-to-Read/Watch,
// honoring the optional type/genre pre-filters). `pickRandom` then chooses one.
//
// The choice strategy is a genuine design decision with several valid answers,
// so it lives here in its own function — see the note above pickRandom().
// ---------------------------------------------------------------------------

/**
 * Build the pool of eligible titles for a roll.
 * Only PLANNING entries qualify; type/genre filters narrow further.
 */
export function candidatePool(entries, { type = null, genre = null } = {}) {
  return entries.filter((e) => {
    if (e.status !== 'PLANNING') return false
    if (type && e.type !== type) return false
    if (genre && !e.genres?.includes(genre)) return false
    return true
  })
}

/**
 * Choose one entry from the candidate pool.
 *
 * DESIGN NOTE — this is deliberately swappable. The default is a plain uniform
 * pick that simply avoids repeating the immediately-previous result (so two
 * rolls in a row don't feel "stuck"). Reasonable alternatives you might prefer:
 *   • weight by AniList averageScore so acclaimed titles surface more often
 *   • weight by how long ago the title was added (favor your backlog)
 *   • fully uniform with no anti-repeat guard
 *
 * @param pool    eligible entries from candidatePool()
 * @param prevId  id of the last pick, to avoid an immediate repeat (optional)
 * @returns a single entry, or null if the pool is empty
 */
export function pickRandom(pool, prevId = null) {
  if (!pool.length) return null
  if (pool.length === 1) return pool[0]

  // Avoid immediately repeating the previous pick when we have alternatives.
  const choices = prevId ? pool.filter((e) => e.id !== prevId) : pool
  const from = choices.length ? choices : pool
  return from[Math.floor(Math.random() * from.length)]
}

/**
 * Produce a shuffled reel of covers for the slot-machine spin animation. We pad
 * short pools by repeating entries so the reel always has enough frames to feel
 * like a spin, and end on the chosen winner.
 */
export function buildReel(pool, winner, length = 24) {
  if (!pool.length) return []
  const reel = []
  for (let i = 0; i < length - 1; i++) {
    reel.push(pool[Math.floor(Math.random() * pool.length)])
  }
  reel.push(winner) // land on the winner
  return reel
}
