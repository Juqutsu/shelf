import { SectionHead } from '../ui/SectionHead.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { VolumeCard } from './VolumeCard.jsx'

/**
 * One section: a head, a row of six, and a way in. The rank is passed down only
 * when the section is ranked — VolumeCard prints the obi on exactly that
 * condition, so the flag lives in the registry and nowhere else.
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

      {loading ? (
        <div className="mt-3 grid grid-cols-3 gap-4 sm:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="aspect-[2/3] w-full rounded-card" />
          ))}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-4 sm:grid-cols-6">
          {media.map((item, i) => (
            <VolumeCard
              key={item.id}
              media={item}
              rank={section.ranked ? i + 1 : undefined}
              onPick={onPick}
            />
          ))}
        </div>
      )}
    </section>
  )
}
