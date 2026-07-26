import { useRef } from 'react'
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion'
import { cn } from '../../lib/cn.js'

// Springs are deliberately soft and slightly under-damped: a book turned in the
// hand settles, it doesn't snap. Tuned so the card is still moving for ~250ms
// after the pointer stops.
const SPRING = { stiffness: 220, damping: 20, mass: 0.55 }
const SPRING_FAST = { stiffness: 320, damping: 30, mass: 0.4 }

/**
 * A card that tilts toward the pointer in 3D, with a specular sheen sweeping
 * across it — the way light travels over a glossy printed cover as you turn it.
 *
 * Built on framer-motion rather than a drop-in tilt library because the sheen
 * has to be driven by the *same* springs as the rotation. Off-the-shelf tilt
 * components animate the transform on their own timeline, so the highlight
 * visibly lags behind the surface it is supposed to be reflecting off.
 *
 * Children sit in a `preserve-3d` context: give any child `translateZ(Npx)` and
 * it will parallax against the cover as the card moves.
 *
 * Degrades to a static wrapper under `prefers-reduced-motion`, and never engages
 * for touch pointers, where there is no hover to drive it.
 *
 * @param max      peak rotation in degrees at the card's corner
 * @param lift     how far the card rises toward the viewer on hover, in px
 * @param glare    render the specular sweep
 * @param scale    hover scale, applied on top of the tilt
 * @param enabled  false renders a static wrapper, as under reduced motion
 */
export function TiltCard({
  children,
  className,
  max = 10,
  lift = 26,
  glare = true,
  scale = 1.02,
  enabled = true,
  ...rest
}) {
  const ref = useRef(null)
  const reduced = useReducedMotion()

  // Pointer position relative to the card centre, in the range -0.5 … 0.5.
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  // 0 at rest, 1 while the pointer is over the card.
  const hover = useMotionValue(0)

  const sx = useSpring(px, SPRING)
  const sy = useSpring(py, SPRING)
  const engage = useSpring(hover, SPRING_FAST)

  // Vertical pointer position drives rotateX, inverted — pointing at the top of
  // the card tips its top edge away from the viewer.
  const rotateX = useTransform(sy, [-0.5, 0.5], [max, -max])
  const rotateY = useTransform(sx, [-0.5, 0.5], [-max, max])
  const z = useTransform(engage, [0, 1], [0, lift])
  const s = useTransform(engage, [0, 1], [1, scale])

  // The highlight tracks the pointer on the same springs as the rotation, so
  // surface and reflection read as one physical object.
  const sheen = useTransform(
    [sx, sy],
    ([x, y]) =>
      `radial-gradient(130% 95% at ${(x + 0.5) * 100}% ${(y + 0.5) * 100}%, ` +
      `rgba(255,255,255,0.45), rgba(255,255,255,0.09) 38%, transparent 66%)`,
  )

  const handleMove = (e) => {
    if (e.pointerType !== 'mouse') return
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    px.set((e.clientX - r.left) / r.width - 0.5)
    py.set((e.clientY - r.top) / r.height - 0.5)
    hover.set(1)
  }

  const reset = () => {
    hover.set(0)
    px.set(0)
    py.set(0)
  }

  if (reduced || !enabled) {
    return (
      <div ref={ref} className={cn('relative', className)} {...rest}>
        {children}
      </div>
    )
  }

  return (
    <div
      ref={ref}
      className={cn('relative', className)}
      style={{ perspective: 900 }}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      onPointerCancel={reset}
      {...rest}
    >
      <motion.div
        className="preserve-3d relative h-full w-full"
        style={{ rotateX, rotateY, z, scale: s }}
      >
        {children}

        {glare && (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-0 z-30 rounded-card mix-blend-soft-light"
            style={{ backgroundImage: sheen, opacity: engage }}
          />
        )}
      </motion.div>
    </div>
  )
}
