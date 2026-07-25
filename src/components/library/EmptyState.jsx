import { motion } from 'framer-motion'

const COPY = {
  library: {
    title: 'Nothing on the shelf yet',
    body: 'Find a series and add it. It shows up here with a bookmark in it, ready to count.',
    action: 'Find something',
  },
  filter: {
    title: 'No volumes match',
    body: 'Change the status or clear the filters to see the rest of the shelf.',
    action: null,
  },
  plan: {
    title: 'Nothing planned yet',
    body: 'Mark a few titles as planned and the picker can choose one for you.',
    action: null,
  },
}

/**
 * Empty states are drawn as an empty shelf: three unfilled volume slots resting
 * on a rule. It states the situation literally instead of reaching for a mascot,
 * and the slots animate in one after another so the space reads as waiting to be
 * filled rather than broken.
 */
export function EmptyState({ variant = 'library', onAction }) {
  const copy = COPY[variant] ?? COPY.library

  return (
    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
      <div aria-hidden className="mb-7">
        <div className="flex items-end gap-2.5">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.09, duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
              className="screentone h-[72px] w-12 border border-dashed border-rule/30"
            />
          ))}
        </div>
        <div className="mt-1 h-[3px] w-full bg-rule/25" />
      </div>

      <h3 className="fs-wide text-lg font-extrabold text-ink">{copy.title}</h3>
      <p className="text-balance mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
        {copy.body}
      </p>
      {copy.action && onAction && (
        <button onClick={onAction} className="btn-riso mt-6">
          {copy.action}
        </button>
      )}
    </div>
  )
}
