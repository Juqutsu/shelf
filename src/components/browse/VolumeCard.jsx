import { bestTitle } from '../../lib/types.js'
import { useLibrary } from '../../context/LibraryContext.jsx'

/**
 * One volume on a shelf of them. One mark sits on the cover and nothing else
 * does: the bookmark — federal blue, top right, on anything already shelved.
 * It is the one thing on this page AniList cannot print, so it gets the second
 * ink.
 *
 * There used to be a second mark, an obi across the foot carrying the rank.
 * It was the compromise between "this section is ordered" and "show me the
 * covers", and it is gone because the registry no longer needs the compromise:
 * an ordered section is now set as type and never printed as covers at all.
 */
export function VolumeCard({ media, onPick }) {
  const { hasEntry } = useLibrary()
  const title = bestTitle(media.title)
  const shelved = hasEntry(media.id)

  return (
    <button onClick={() => onPick(media)} className="group block text-left" aria-label={shelved ? `${title}, on your shelf` : title}>
      <span className="relative block aspect-[2/3] overflow-hidden rounded-card shadow-vol ring-1 ring-rule/15 transition-shadow group-hover:shadow-vol-lift">
        <img
          src={media.coverImage?.large}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
        />

        {shelved && (
          <span
            aria-hidden
            className="absolute right-2 top-0 block h-5 w-[13px] bg-blue"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)' }}
          />
        )}

      </span>

      <span className="mt-1.5 line-clamp-2 block text-xs font-semibold leading-snug text-ink">
        {title}
      </span>
      <span aria-hidden className="mt-0.5 flex items-baseline gap-1.5">
        {media.averageScore != null && (
          <span className="tabular text-[10.5px] font-bold text-blue">{media.averageScore}</span>
        )}
        <span className="tabular text-[9.5px] uppercase tracking-[0.06em] text-ink-muted">
          {shelved ? 'on your shelf' : (media.format ?? '')}
        </span>
      </span>
    </button>
  )
}
