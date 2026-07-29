/** @type {import('tailwindcss').Config} */

// ---------------------------------------------------------------------------
// Design system: "Tankōbon" — a shelf of printed volumes rendered in Riso ink.
//
// Two inks on paper, nothing more:
//   riso  — fluorescent pink, the single action colour
//   blue  — federal blue, reserved for data series and secondary marks
// Everything else is paper and ink. Light mode is newsprint; dark mode is the
// same two inks glowing on warm black, the way a Riso poster reads at night.
// ---------------------------------------------------------------------------
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Every value resolves to a CSS variable (see index.css) as an "R G B"
      // triplet, so one class works in both themes and the <alpha-value>
      // placeholder keeps Tailwind's /opacity modifiers working.
      colors: {
        paper: {
          DEFAULT: 'rgb(var(--paper) / <alpha-value>)',
          2: 'rgb(var(--paper-2) / <alpha-value>)', // raised — cards, menus
          3: 'rgb(var(--paper-3) / <alpha-value>)', // recessed — wells, tracks
        },
        ink: {
          DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
          muted: 'rgb(var(--ink-muted) / <alpha-value>)',
        },
        // `rule` is the neutral used only through an alpha modifier for hairlines
        // and tints: border-rule/15, bg-rule/5. It flips black↔paper per theme.
        rule: 'rgb(var(--rule) / <alpha-value>)',
        riso: {
          DEFAULT: 'rgb(var(--riso) / <alpha-value>)',
          deep: 'rgb(var(--riso-deep) / <alpha-value>)',
          ink: 'rgb(var(--riso-ink) / <alpha-value>)', // text printed on riso
          // riso set AS text. Use text-riso-text, never text-riso: the brand
          // pink does not clear AA on light stock. See the note in index.css.
          text: 'rgb(var(--riso-text) / <alpha-value>)',
        },
        blue: {
          DEFAULT: 'rgb(var(--blue) / <alpha-value>)',
          deep: 'rgb(var(--blue-deep) / <alpha-value>)',
        },
      },
      fontFamily: {
        // One superfamily, three widths. See the .fs-* utilities in index.css.
        display: ['Archivo', 'system-ui', 'sans-serif'],
        sans: ['Archivo', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        // Printed matter has tight corners. Nothing here is pill-shaped except
        // deliberate ink dots.
        card: '3px',
        obi: '2px',
      },
      boxShadow: {
        // Books cast contact shadows, not glows.
        vol: '0 1px 2px rgb(var(--cast) / 0.28), 0 8px 18px -8px rgb(var(--cast) / 0.42)',
        'vol-lift':
          '0 2px 4px rgb(var(--cast) / 0.3), 0 30px 50px -18px rgb(var(--cast) / 0.55)',
        plate: '0 1px 0 rgb(var(--rule) / 0.08), 0 12px 28px -16px rgb(var(--cast) / 0.5)',
        // The offset "print misregistration" shadow used on the primary button.
        misprint: '3px 3px 0 rgb(var(--blue) / 0.9)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'ink-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // The obi band sliding off a volume.
        'obi-off': {
          '0%': { transform: 'translateY(0)' },
          '100%': { transform: 'translateY(110%)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.4s infinite',
        'ink-in': 'ink-in 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
    },
  },
  plugins: [],
}
