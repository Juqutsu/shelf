/**
 * The page header, printed once.
 *
 * Every view had rolled its own: six headline clamps between 2.75rem and
 * 4.25rem, four rule widths, five band heights, and one view with no band at
 * all. None of that variation meant anything — it was six people solving the
 * same problem on six different days. This is the one answer.
 *
 * What this component owns is the print treatment: the screentone band, the
 * type scale, the riso rule, and the top padding. What it deliberately does NOT
 * own is the gap to whatever follows, because that genuinely differs — a search
 * field wants different air than a tab bar. Callers pass that as `className`.
 */
export function PageHead({ title, kicker, subtitle, above, align = 'left', className = '' }) {
  const centered = align === 'center'

  return (
    <header className={`relative pt-8 sm:pt-12 ${centered ? 'text-center' : ''} ${className}`}>
      {/* The band is anchored to the header, not the page, so anything passed
          as `above` sits inside the tone rather than floating over bare paper. */}
      <span
        aria-hidden
        className="screentone tone-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-36"
      />

      {/* One slot, for the one view that carries a back affordance. It belongs
          to the header block visually, so it is rendered here rather than left
          as a sibling with its own margin to keep in sync.
          The wrapper is load-bearing: .eyebrow is inline-flex, so a back link
          and a kicker both carrying it would otherwise share a line. */}
      {above && <div className="mb-3">{above}</div>}

      {kicker && <p className="eyebrow">{kicker}</p>}

      {/* Title takes a node, not a string: two views break their headline across
          two lines and that lockup is part of the design, not a wrap artefact. */}
      <h1
        className={`fs-xwide text-[clamp(2rem,5.5vw,3.6rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.035em] text-ink ${
          kicker || above ? 'mt-4' : ''
        }`}
      >
        {title}
      </h1>

      <span
        aria-hidden
        className={`mt-5 block h-[3px] w-20 bg-riso ${centered ? 'mx-auto' : ''}`}
      />

      {subtitle && (
        <p
          className={`mt-5 max-w-md text-sm leading-relaxed text-ink-muted ${
            centered ? 'mx-auto' : ''
          }`}
        >
          {subtitle}
        </p>
      )}
    </header>
  )
}
