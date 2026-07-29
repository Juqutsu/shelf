import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * The em-dash rule, enforced rather than remembered.
 *
 * The house convention is that no user-visible string carries an em-dash (—) or
 * an en-dash (–). Both had crept into seven strings by the time the design audit
 * looked, including the <title> tag, which is the single most-seen string in the
 * product. A convention that depends on catching it in review is not a
 * convention.
 *
 * Comments are exempt: they are for us, not for the reader, and the codebase
 * uses em-dashes in prose comments throughout.
 *
 * Rather than pattern-match "is this a comment", the scanner below walks the
 * file once and tracks which construct it is inside. That distinction is the
 * whole test, and it cannot be done with a regex: a URL inside a string literal
 * contains // and would otherwise blank the rest of the line, hiding real
 * findings. JSX text is deliberately treated as code, because that is exactly
 * where a visible dash would sit:
 *
 *     <p>That page didn't load — try again</p>
 */

const BANNED = /[—–]/

const ROOT = process.cwd()
const BANNED_LABEL = { '—': 'em-dash', '–': 'en-dash' }

/**
 * Every shipped source file under src/, plus the HTML entry point.
 *
 * Test files are excluded. Nothing in them reaches a reader, and their describe
 * and it titles are prose written for us, which is the same exemption comments
 * get. This file in particular has to contain both characters to define them.
 */
function sourceFiles(dir = join(ROOT, 'src'), acc = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sourceFiles(path, acc)
    else if (/\.jsx?$/.test(name) && !/\.test\.jsx?$/.test(name)) acc.push(path)
  }
  return acc
}

/**
 * Replace every comment body with spaces, preserving offsets so reported line
 * numbers stay true. Everything not a comment survives, including JSX text,
 * string literals and template literals.
 */
function blankComments(src) {
  const out = src.split('')
  // 'code' | 'line' | 'block' | "'" | '"' | '`'
  let state = 'code'
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    const next = src[i + 1]

    if (state === 'line') {
      if (c === '\n') state = 'code'
      else out[i] = ' '
      continue
    }
    if (state === 'block') {
      if (c === '*' && next === '/') {
        out[i] = out[i + 1] = ' '
        i++
        state = 'code'
      } else if (c !== '\n') out[i] = ' '
      continue
    }
    if (state === "'" || state === '"' || state === '`') {
      if (c === '\\') i++ // escape consumes the next char, whatever it is
      else if (c === state) state = 'code'
      continue
    }

    // state === 'code'
    if (c === '/' && next === '/') {
      out[i] = out[i + 1] = ' '
      i++
      state = 'line'
    } else if (c === '/' && next === '*') {
      out[i] = out[i + 1] = ' '
      i++
      state = 'block'
    } else if (c === "'" || c === '"' || c === '`') {
      state = c
    }
  }
  return out.join('')
}

/** HTML needs only <!-- --> stripped; the inline script carries no comments. */
function blankHtmlComments(src) {
  return src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
}

function findings(path, cleaned) {
  const hits = []
  cleaned.split('\n').forEach((line, i) => {
    for (const ch of line) {
      if (BANNED.test(ch)) {
        hits.push(`${relative(ROOT, path)}:${i + 1} contains an ${BANNED_LABEL[ch]}: ${line.trim()}`)
        break
      }
    }
  })
  return hits
}

describe('typography', () => {
  it('ships no em-dash or en-dash in any user-visible string', () => {
    const hits = sourceFiles().flatMap((p) =>
      findings(p, blankComments(readFileSync(p, 'utf8'))),
    )
    const html = join(ROOT, 'index.html')
    hits.push(...findings(html, blankHtmlComments(readFileSync(html, 'utf8'))))

    expect(hits).toEqual([])
  })

  it('still sees a dash that is outside a comment', () => {
    const src = ['// a comment with an — em-dash', 'const label = "a string with an — em-dash"'].join(
      '\n',
    )
    const hits = findings('sample.js', blankComments(src))
    expect(hits).toHaveLength(1)
    expect(hits[0]).toContain('sample.js:2')
  })

  it('does not mistake a URL inside a string for a comment', () => {
    // Without string tracking, the // in the URL would blank the rest of the
    // line and the dash after it would go unreported.
    const src = 'const u = "https://example.com" + "— visible"'
    expect(findings('sample.js', blankComments(src))).toHaveLength(1)
  })

  it('treats JSX text as visible', () => {
    const src = '<p>That page didn’t load — try again</p>'
    expect(findings('sample.jsx', blankComments(src))).toHaveLength(1)
  })
})
