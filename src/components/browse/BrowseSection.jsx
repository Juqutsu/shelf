import { SectionHead } from '../ui/SectionHead.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { RankedList } from '../ui/RankedList.jsx'
import { VolumeCard } from './VolumeCard.jsx'

/**
 * One section: a head, its content, and a way in. Whether the content is a row
 * of covers or an ordered list is the registry's call, not this component's —
 * it reads `display` and nothing else.
 *
 * Two of the five sections on each tab are ordered, so the page alternates
 * instead of printing the same wall of covers five times.
 */
export function BrowseSection({ section, media, loading, onPick, onViewAll }) {
  return (
    <section>
      <SectionHead
        label={section.label}
        action={
          <button
            onClick={onViewAll}
            className="eyebrow shrink-0 text-riso-text hover:underline"
          >
            View all →
          </button>
        }
      />

      {section.display === 'rank' ? (
        <RankedList
          className="mt-2"
          media={media}
          loading={loading ? 6 : 0}
          columns={2}
          onPick={onPick}
        />
      ) : loading ? (
        <div className="mt-3 grid grid-cols-3 gap-4 sm:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="aspect-[2/3] w-full rounded-card" />
          ))}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-4 sm:grid-cols-6">
          {media.map((item) => (
            <VolumeCard key={item.id} media={item} onPick={onPick} />
          ))}
        </div>
      )}
    </section>
  )
}
