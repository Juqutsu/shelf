import { motion } from 'framer-motion'

/**
 * A headline number, set the way a printed table sets one: mono, large, with a
 * mono eyebrow above it and a hairline rule between tiles. No icon, no glow —
 * the number is the whole point, and anything beside it competes with it.
 */
export function StatTile({ label, value, sub, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className="border-t-[3px] border-rule/20 pt-3"
    >
      <p className="eyebrow">{label}</p>
      <p className="tabular mt-2 text-[clamp(1.75rem,4.5vw,2.5rem)] font-bold leading-none text-ink">
        {value}
      </p>
      {sub && <p className="mt-1.5 text-[11px] text-ink-muted">{sub}</p>}
    </motion.div>
  )
}
