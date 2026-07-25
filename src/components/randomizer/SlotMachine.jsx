import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'

/**
 * The riffle. Given a `reel` of entries ending on the winner, it flips through
 * covers fast, decelerates, and lands on the last frame — the feeling of running
 * a thumb down a shelf and stopping.
 *
 * Deceleration comes from a per-frame delay that grows cubically, which reads as
 * a physical slowdown rather than a linear fade-out.
 */
export function SlotMachine({ reel, onLand }) {
  const [index, setIndex] = useState(0)
  const timer = useRef(null)

  useEffect(() => {
    if (!reel.length) return
    let i = 0
    const total = reel.length

    const step = () => {
      setIndex(i)
      if (i >= total - 1) {
        onLand?.()
        return
      }
      const progress = i / total
      const delay = 55 + Math.pow(progress, 3) * 340
      i += 1
      timer.current = setTimeout(step, delay)
    }
    step()

    return () => clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reel])

  const current = reel[index]
  const landed = index >= reel.length - 1
  if (!current) return null

  return (
    <div className="flex flex-col items-center">
      {/* A printed frame with a screentone bed showing through behind the
          cover — the volume is being pulled out of the page it sits on. */}
      <div className="screentone relative bg-paper-3 p-2 ring-1 ring-rule/20">
        <div className="relative h-72 w-48 overflow-hidden bg-paper-3 shadow-vol">
          <motion.img
            key={index}
            src={current.coverImage}
            alt=""
            initial={{ opacity: 0.35, y: landed ? 0 : -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: landed ? 0.35 : 0.05 }}
            className="h-full w-full object-cover"
          />
        </div>

        {/* The bookmark drops into place the moment it lands. */}
        {landed && (
          <motion.span
            aria-hidden
            initial={{ y: -34 }}
            animate={{ y: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 22 }}
            className="absolute right-7 top-0 h-11 w-3 bg-riso"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)' }}
          />
        )}
      </div>

      {!landed && (
        <motion.p
          animate={{ opacity: [0.35, 1, 0.35] }}
          transition={{ duration: 0.8, repeat: Infinity }}
          className="eyebrow mt-5"
        >
          Riffling
        </motion.p>
      )}
    </div>
  )
}
