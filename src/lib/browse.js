// ---------------------------------------------------------------------------
// Browse's queries. Both are generated from the section registry, so the ten
// sections exist in exactly one place.
//
// The overview is ONE document with five aliased Page fields. Five separate
// requests would be five passes through the 700 ms queue in anilist.js — 3.5 s
// before the page is complete. Aliases make it one.
// ---------------------------------------------------------------------------

import { gql, MEDIA_FIELDS } from './anilist.js'
import { SECTIONS, sectionDates } from '../components/browse/sections.js'
import { FORMATS, GENRES, STATUSES, YEARS } from './genres.js'

const OVERVIEW_PER_PAGE = 6
const LIST_PER_PAGE = 30

// AniList reads an explicitly-null isAdult as "match nothing", so the argument
// is written into the query string rather than passed as a variable. Absent
// means no restriction; `isAdult: true` would return ONLY adult titles.
const adultArg = (allowAdult) => (allowAdult ? '' : ', isAdult: false')

// Enums go in bare, strings go in quoted, numbers go in bare. Every argument
// this app sends is one of those three.
const ENUM_ARGS = new Set(['type', 'season', 'format', 'status', 'sort'])

function renderArgs(args) {
  return Object.entries(args)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => {
      if (ENUM_ARGS.has(key)) return `${key}: ${value}`
      if (typeof value === 'number') return `${key}: ${value}`
      if (Array.isArray(value)) return `${key}: [${value.map((v) => `"${v}"`).join(', ')}]`
      return `${key}: "${value}"`
    })
    .join(', ')
}

export function buildOverviewQuery(tab, allowAdult, dates) {
  const fields = SECTIONS[tab]
    .map((s) => {
      const args = renderArgs({ ...s.args(dates), sort: s.sort })
      return `    ${s.key}: Page(perPage: ${OVERVIEW_PER_PAGE}) {
      media(${args}${adultArg(allowAdult)}) { ${MEDIA_FIELDS} }
    }`
    })
    .join('\n')

  return `query Browse {\n${fields}\n}`
}

/** Every section of one sub-tab, in a single request. */
export async function fetchOverview(tab, allowAdult = false, signal) {
  const dates = sectionDates()
  const data = await gql(buildOverviewQuery(tab, allowAdult, dates), {}, signal)
  const out = {}
  for (const s of SECTIONS[tab]) out[s.key] = data?.[s.key]?.media ?? []
  return out
}

// The filter values arrive from the URL query string, which is user input, and
// `format` and `status` are emitted as bare enums — unquoted, unescaped, straight
// into the document. So the values are checked against fixed sets, not merely the
// keys: anything unrecognised is dropped rather than forwarded. This is the whole
// reason a URL cannot write GraphQL here.
const FORMAT_VALUES = new Set([...FORMATS.anime, ...FORMATS.manga])
const STATUS_VALUES = new Set(STATUSES)

function filterArgs(filters = {}) {
  const args = {}
  if (GENRES.includes(filters.genre)) args.genre_in = [filters.genre]
  if (YEARS.includes(String(filters.year ?? ''))) args.seasonYear = Number(filters.year)
  if (FORMAT_VALUES.has(filters.format)) args.format = filters.format
  if (STATUS_VALUES.has(filters.status)) args.status = filters.status
  return args
}

export function buildListQuery(section, allowAdult, filters) {
  const args = renderArgs({
    ...section.args(sectionDates()),
    ...filterArgs(filters),
    sort: section.sort,
  })

  return `query BrowseList($page: Int) {
    Page(page: $page, perPage: ${LIST_PER_PAGE}) {
      pageInfo { currentPage hasNextPage total }
      media(${args}${adultArg(allowAdult)}) { ${MEDIA_FIELDS} }
    }
  }`
}

/** One page of one section, with whatever filters are set. */
export async function fetchList({ section, filters, page = 1 }, allowAdult = false, signal) {
  const data = await gql(buildListQuery(section, allowAdult, filters), { page }, signal)
  return {
    media: data?.Page?.media ?? [],
    hasNextPage: Boolean(data?.Page?.pageInfo?.hasNextPage),
    total: data?.Page?.pageInfo?.total ?? 0,
  }
}
