// ---------------------------------------------------------------------------
// The app's routes, as pure data. This module never touches window: it turns a
// hash into a route and a route back into a hash, and that is all. useRoute.js
// is the only thing that knows a browser exists.
//
// An unknown hash resolves to the shelf rather than throwing, for the same
// reason an unreadable cache resolves to an empty one: a bad URL must cost the
// user a redirect, never the page.
// ---------------------------------------------------------------------------

const FLAT = {
  find: 'find',
  pick: 'randomizer',
  stats: 'stats',
  settings: 'settings',
}

// The reverse of FLAT, so formatHash never drifts from parseHash.
const SEGMENT = Object.fromEntries(Object.entries(FLAT).map(([seg, name]) => [name, seg]))

const TABS = ['anime', 'manga']
const HOME = { name: 'library', params: {}, query: {} }

const tabOr = (value) => (TABS.includes(value) ? value : 'anime')

function parseQuery(search) {
  const query = {}
  if (!search) return query
  for (const [key, value] of new URLSearchParams(search)) {
    if (value) query[key] = value
  }
  return query
}

export function parseHash(hash = '') {
  const raw = String(hash).replace(/^#/, '')
  const [pathPart, search] = raw.split('?')
  const segments = pathPart.split('/').filter(Boolean)
  const query = parseQuery(search)

  if (segments.length === 0) return HOME

  const [head, ...rest] = segments

  if (FLAT[head]) return { name: FLAT[head], params: {}, query }

  if (head === 'browse') {
    return { name: 'browse', params: { tab: tabOr(rest[0]) }, query }
  }

  if (head === 'list' && rest.length >= 2) {
    return { name: 'list', params: { tab: tabOr(rest[0]), section: rest[1] }, query }
  }

  return HOME
}

export function formatHash({ name, params = {}, query = {} }) {
  // Sorted so the same filters always produce the same string — otherwise two
  // identical states would be two different URLs and two different cache keys.
  const search = new URLSearchParams(
    Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .sort(([a], [b]) => a.localeCompare(b))
  ).toString().replace(/\+/g, '%20')
  const suffix = search ? `?${search}` : ''

  if (name === 'browse') return `#/browse/${tabOr(params.tab)}${suffix}`
  if (name === 'list') return `#/list/${tabOr(params.tab)}/${params.section}${suffix}`
  if (SEGMENT[name]) return `#/${SEGMENT[name]}${suffix}`
  return `#/${suffix}`
}
