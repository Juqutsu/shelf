import { useEffect } from 'react'
import { usePrefs } from '../../context/PreferencesContext.jsx'
import { useToast } from '../ui/Toast.jsx'
import { SectionHead } from '../ui/SectionHead.jsx'
import { Segmented, BOOL_OPTIONS, SelectField } from './Segmented.jsx'
import { SettingRow } from './SettingRow.jsx'
import { SORT_OPTIONS } from '../../lib/types.js'

const THEME_OPTIONS = [
  { value: 'light', label: 'Newsprint' },
  { value: 'dark', label: 'Ink' },
  { value: 'system', label: 'System' },
]

const DENSITY_OPTIONS = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
]

const MOTION_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'always', label: 'Reduced' },
]

const VIEW_OPTIONS = [
  { value: 'grid', label: 'Grid' },
  { value: 'list', label: 'List' },
]

// Four options with labels this long would wrap a segmented row on mobile, so
// sort is the one setting that uses the native control.
const SORT_SELECT_OPTIONS = SORT_OPTIONS.map((o) => ({ value: o.key, label: o.label }))

/**
 * Settings. Not a navbar tab: the four tabs are things you do, this is how
 * they behave. The header follows Discover — eyebrow, uppercase headline,
 * screentone band — so the page arrives in the same typographic voice rather
 * than inventing a settings look.
 */
export function SettingsView() {
  const { prefs, setPref, persistOk } = usePrefs()
  const toast = useToast()

  // A setting that silently failed to save is worse than one that refused to
  // change: the control shows the new value and the next reload undoes it.
  useEffect(() => {
    if (!persistOk) {
      toast("Couldn't save your settings on this device. They'll reset on reload.", 'error')
    }
  }, [persistOk, toast])

  return (
    <div className="mx-auto max-w-3xl">
      <header className="relative pb-8 pt-8 sm:pt-12">
        <span
          aria-hidden
          className="screentone tone-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-36"
        />
        <p className="eyebrow">Preferences · this device only</p>
        <h1 className="fs-xwide mt-4 text-[clamp(2.1rem,6.5vw,3.4rem)] font-extrabold uppercase leading-[0.92] tracking-[-0.035em] text-ink">
          Settings
        </h1>
        <span aria-hidden className="mt-5 block h-[3px] w-20 bg-riso" />
        <p className="mt-5 max-w-md text-sm leading-relaxed text-ink-muted">
          These stay on this device. Your shelf syncs to your account; how it looks does not.
        </p>
      </header>

      <section className="pb-4">
        <SectionHead label="Appearance" />
        <div className="mt-2">
          <SettingRow
            label="Theme"
            description="System follows your operating system and changes with it."
            control={
              <Segmented
                value={prefs.theme}
                onChange={(v) => setPref('theme', v)}
                options={THEME_OPTIONS}
              />
            }
          />
          <SettingRow
            label="Density"
            description="How many covers fit across the shelf."
            control={
              <Segmented
                value={prefs.density}
                onChange={(v) => setPref('density', v)}
                options={DENSITY_OPTIONS}
              />
            }
          />
          <SettingRow
            label="Cover tilt"
            description="Covers lean toward the pointer with a moving highlight."
            control={
              <Segmented
                value={prefs.coverTilt}
                onChange={(v) => setPref('coverTilt', v)}
                options={BOOL_OPTIONS}
              />
            }
          />
          <SettingRow
            label="Motion"
            description="Reduced turns off animation everywhere. System already follows your OS setting."
            control={
              <Segmented
                value={prefs.reduceMotion}
                onChange={(v) => setPref('reduceMotion', v)}
                options={MOTION_OPTIONS}
              />
            }
          />
        </div>
      </section>

      <section className="pb-4">
        <SectionHead label="Shelf" className="mt-8" />
        <div className="mt-2">
          <SettingRow
            label="Remember filters"
            description="Keep your status, type, genre, sort and view between visits."
            control={
              <Segmented
                value={prefs.rememberFilters}
                onChange={(v) => setPref('rememberFilters', v)}
                options={BOOL_OPTIONS}
              />
            }
          />
          <SettingRow
            label="Start view"
            description="Which layout the shelf opens in."
            disabled={prefs.rememberFilters}
            control={
              <Segmented
                value={prefs.defaultView}
                onChange={(v) => setPref('defaultView', v)}
                options={VIEW_OPTIONS}
                disabled={prefs.rememberFilters}
              />
            }
          />
          <SettingRow
            label="Default sort"
            description="Which order the shelf opens in."
            disabled={prefs.rememberFilters}
            control={
              <SelectField
                label="Default sort"
                value={prefs.defaultSort}
                onChange={(v) => setPref('defaultSort', v)}
                options={SORT_SELECT_OPTIONS}
                disabled={prefs.rememberFilters}
              />
            }
          />
          <SettingRow
            label="Complete on last unit"
            description="Reaching the final chapter or episode moves a title to Completed by itself."
            control={
              <Segmented
                value={prefs.completeOnLastUnit}
                onChange={(v) => setPref('completeOnLastUnit', v)}
                options={BOOL_OPTIONS}
              />
            }
          />
        </div>
      </section>

      <section className="pb-4">
        <SectionHead label="Search" className="mt-8" />
        <div className="mt-2">
          <SettingRow
            label="Allow adult titles"
            description="Adult results are hidden by default. This lets them appear in search."
            control={
              <Segmented
                value={prefs.allowAdult}
                onChange={(v) => setPref('allowAdult', v)}
                options={BOOL_OPTIONS}
              />
            }
          />
        </div>
      </section>
    </div>
  )
}
