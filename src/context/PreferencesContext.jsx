import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { defaultPrefs, loadPrefs, savePrefs } from '../lib/prefs.js'

// ---------------------------------------------------------------------------
// Device-local preferences. Replaces the old ThemeContext: theme is now one
// field among several, and gains a third value, 'system'.
// ---------------------------------------------------------------------------

const PreferencesContext = createContext(null)

const DARK_QUERY = '(prefers-color-scheme: dark)'
const MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export function PreferencesProvider({ children }) {
  const [prefs, setPrefs] = useState(loadPrefs)

  // Persisting is a side effect of prefs changing, which keeps setPref's
  // identity stable — consumers list it in effect dependencies. False once a
  // write has failed; SettingsView turns that into a visible message, since
  // this provider sits above the toaster and cannot raise one itself.
  const [persistOk, setPersistOk] = useState(true)

  useEffect(() => {
    setPersistOk(savePrefs(prefs))
  }, [prefs])

  // Tracks the OS theme so `theme: 'system'` reacts while the app is open.
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DARK_QUERY).matches,
  )

  useEffect(() => {
    if (prefs.theme !== 'system') return
    const mq = window.matchMedia(DARK_QUERY)
    const onChange = (e) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    setSystemDark(mq.matches)
    return () => mq.removeEventListener('change', onChange)
  }, [prefs.theme])

  const resolvedTheme = prefs.theme === 'system' ? (systemDark ? 'dark' : 'light') : prefs.theme

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
  }, [resolvedTheme])

  // The reduced-motion CSS in index.css keys off the OS query. MotionConfig
  // below only governs framer-motion, so without this attribute the app's own
  // "always" setting would leave every CSS transition running.
  useEffect(() => {
    document.documentElement.dataset.reduceMotion = prefs.reduceMotion
  }, [prefs.reduceMotion])

  // Tracks the OS motion preference, mirroring how `systemDark` tracks theme.
  const [systemReduce, setSystemReduce] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOTION_QUERY).matches,
  )

  useEffect(() => {
    const mq = window.matchMedia(MOTION_QUERY)
    const onChange = (e) => setSystemReduce(e.matches)
    mq.addEventListener('change', onChange)
    setSystemReduce(mq.matches)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  /**
   * Whether motion should be suppressed right now — the app's own setting or
   * the OS asking for it.
   *
   * MotionConfig below stops framer-motion from *moving* things, but it keeps
   * animating opacity, because a fade cannot trigger vestibular symptoms. That
   * is the right default for a fade-in; it is the wrong answer for a sequential
   * exit-then-enter, which is two flashes with nothing moving to explain them.
   * Components that own such a transition read this and go instant instead.
   */
  const reducedMotion = prefs.reduceMotion === 'always' || systemReduce

  const setPref = useCallback((key, value) => {
    setPrefs((current) => ({ ...current, [key]: value }))
  }, [])

  const toggleTheme = useCallback(() => {
    setPref('theme', resolvedTheme === 'dark' ? 'light' : 'dark')
  }, [resolvedTheme, setPref])

  const value = useMemo(
    () => ({ prefs, setPref, resolvedTheme, toggleTheme, persistOk, reducedMotion }),
    [prefs, setPref, resolvedTheme, toggleTheme, persistOk, reducedMotion],
  )

  return (
    <PreferencesContext.Provider value={value}>
      {/* 'user' honours the OS setting; 'always' forces motion off on top of
          it. There is deliberately no 'never' — the app may reinforce the
          system choice but must never override it. */}
      <MotionConfig reducedMotion={prefs.reduceMotion === 'always' ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </PreferencesContext.Provider>
  )
}

export function usePrefs() {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePrefs must be used within a PreferencesProvider')
  return ctx
}
