import { cn } from '../../lib/cn.js'

/**
 * One setting: name and reason on the left, control on the right. The
 * description is not decoration — a setting whose effect is not obvious from
 * its label needs a sentence, or people never touch it.
 */
export function SettingRow({ label, description, control, disabled = false }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-6 gap-y-3',
        'border-b border-rule/12 py-4 last:border-b-0',
      )}
    >
      <div className="min-w-[12rem] flex-1">
        <p className={cn('text-sm font-semibold text-ink', disabled && 'opacity-40')}>{label}</p>
        {description && (
          <p className={cn('mt-1 text-[13px] leading-relaxed text-ink-muted', disabled && 'opacity-40')}>
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  )
}
