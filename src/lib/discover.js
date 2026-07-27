// ---------------------------------------------------------------------------
// Discover's AniList queries. This module talks to the network and makes no
// decisions: what counts as news, which season it is, and what leads the page
// are all worked out by pure modules under components/discover.
//
// Every call goes through `gql`, which is the app's single rate-limited queue.
// ---------------------------------------------------------------------------

import { gql, MEDIA_FIELDS } from './anilist.js'

// AniList reads an explicitly-null `isAdult` as "match nothing", so the
// argument is built into the query string rather than passed as a variable.
// Absent means "no restriction"; `isAdult: true` would return ONLY adult
// titles, which is not what the preference asks for.
const adultArg = (allowAdult) => (allowAdult ? '' : ', isAdult: false')

/** What the catalogue is moving on right now, across every type. */
export async function fetchTrending(allowAdult = false, signal) {
  const query = /* GraphQL */ `
    query Trending($page: Int) {
      Page(page: $page, perPage: 20) {
        media(sort: TRENDING_DESC${adultArg(allowAdult)}) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `
  const data = await gql(query, { page: 1 }, signal)
  return data?.Page?.media ?? []
}

/** The anime airing in one season, most popular first. */
export async function fetchSeason({ season, seasonYear }, allowAdult = false, signal) {
  const query = /* GraphQL */ `
    query Season($season: MediaSeason, $seasonYear: Int, $page: Int) {
      Page(page: $page, perPage: 24) {
        media(
          season: $season
          seasonYear: $seasonYear
          type: ANIME
          sort: POPULARITY_DESC${adultArg(allowAdult)}
        ) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `
  const data = await gql(query, { season, seasonYear, page: 1 }, signal)
  return data?.Page?.media ?? []
}
