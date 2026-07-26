import { motion } from 'framer-motion'
import { Dices, BookOpen } from 'lucide-react'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { progressVerb, unitNoun } from '../../lib/types.js'
import { useToast } from '../ui/Toast.jsx'
import { TypeBadge, MetaBadge, ScoreBadge } from '../ui/Badge.jsx'
import { TiltCard } from '../ui/TiltCard.jsx'

/**
 * The pick, presented once the riffle lands. The only action that matters is
 * starting it, so that's the one thing set in riso; rolling again sits beside it
 * as plain type.
 */
export function HeroResult({ entry, onReroll, onStarted }) {
  const { setStatus } = useLibrary()
  const { prefs } = usePrefs()
  const toast = useToast()

  const start = () => {
    setStatus(entry.id, 'CURRENT')
    toast(`Moved to ${progressVerb(entry.type)}`, 'success')
    onStarted?.()
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      className="plate w-full max-w-xl p-5 sm:p-6"
    >
      <p className="eyebrow">
        Your pick
        <span aria-hidden className="inline-block h-px w-8 bg-rule/25" />
      </p>

      <div className="mt-4 flex flex-col gap-5 sm:flex-row">
        <TiltCard
          className="mx-auto w-36 shrink-0 sm:mx-0"
          max={12}
          lift={18}
          enabled={prefs.coverTilt}
        >
          <img
            src={entry.coverImage}
            alt=""
            className="w-full object-cover shadow-vol-lift ring-1 ring-rule/15"
          />
        </TiltCard>

        <div className="min-w-0 flex-1">
          <h3 className="fs-wide text-[24px] font-extrabold leading-[1.05] tracking-[-0.025em] text-ink">
            {entry.title}
          </h3>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <TypeBadge typeKey={entry.type} />
            {entry.year && <MetaBadge>{entry.year}</MetaBadge>}
            {entry.totalUnits && (
              <MetaBadge>
                {entry.totalUnits} {unitNoun(entry.type, true)}
              </MetaBadge>
            )}
            <ScoreBadge score={entry.averageScore} />
          </div>

          {entry.genres?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {entry.genres.slice(0, 4).map((g) => (
                <span
                  key={g}
                  className="fs-narrow border border-rule/18 px-2 py-[3px] text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted"
                >
                  {g}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            <button onClick={start} className="btn-riso">
              <BookOpen className="h-4 w-4" />
              Start {progressVerb(entry.type).toLowerCase()}
            </button>
            <button onClick={onReroll} className="btn-plain">
              <Dices className="h-4 w-4" /> Roll again
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
