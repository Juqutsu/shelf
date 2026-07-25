import { cn } from '../../lib/cn.js'

/**
 * A loading placeholder. Instead of the usual grey pulse, this is an unprinted
 * plate: screentone dots with a light sweep passing over them, which reads as
 * "the page hasn't come off the press yet" rather than "something is broken".
 */
export function Skeleton({ className }) {
  return (
    <div
      className={cn('screentone relative overflow-hidden bg-paper-3', className)}
      aria-hidden
    >
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-rule/[0.09] to-transparent" />
    </div>
  )
}

/** Placeholder rows for the search dropdown, matching a real result's height. */
export function SearchSkeleton({ count = 5 }) {
  return (
    <ul className="p-1.5">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex items-center gap-3 p-2">
          <Skeleton className="h-16 w-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="mt-2 h-2.5 w-1/4" />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** A shelf of placeholder volumes, matching the real grid's proportions. */
export function CoverSkeletonGrid({ count = 12 }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3] w-full rounded-card" />
          <Skeleton className="mt-2.5 h-3 w-4/5" />
          <Skeleton className="mt-1.5 h-2 w-1/3" />
        </div>
      ))}
    </div>
  )
}
