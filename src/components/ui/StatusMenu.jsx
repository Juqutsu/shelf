import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ChevronDown, Check } from 'lucide-react'
import { STATUS_ORDER, STATUSES, statusInk, statusLabel } from '../../lib/types.js'
import { StatusDot } from './StatusRibbon.jsx'
import { cn } from '../../lib/cn.js'

/**
 * Status picker. Labels adapt to the media type (Reading vs Watching).
 *
 * Built on Radix so the menu portals out of any clipping or transformed parent,
 * traps focus, supports type-ahead, and closes on the conventions people already
 * expect — none of which the hand-rolled dropdown it replaces got right.
 *
 * @param value    current status key, or null when nothing is set yet
 * @param trigger  optional custom trigger element
 */
export function StatusMenu({ value, typeKey, onChange, align = 'start', trigger }) {
  const current = value ? STATUSES[value] : null

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {trigger || (
          <button
            type="button"
            className="fs-narrow inline-flex items-center gap-2 border border-rule/22 px-3 py-1.5 text-sm font-semibold uppercase tracking-[0.06em] text-ink transition hover:bg-rule/[0.07] data-[state=open]:bg-rule/[0.07]"
          >
            {current ? (
              <>
                <StatusDot statusKey={value} />
                {statusLabel(value, typeKey)}
              </>
            ) : (
              'Set status'
            )}
            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
          </button>
        )}
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            // Above every modal in the app (overlay z-90, content z-95): the
            // entry sheet opens this menu from inside its own dialog, and at
            // the old z-80 the sheet's overlay drew on top of it — the menu
            // was invisible and unclickable whenever it was opened from there.
            'z-[100] min-w-[12rem] border border-rule/15 bg-paper-2 p-1 shadow-plate',
            'data-[state=open]:animate-ink-in',
          )}
        >
          {STATUS_ORDER.map((key) => {
            const active = value === key
            return (
              <DropdownMenu.Item
                key={key}
                onSelect={() => onChange(key)}
                className={cn(
                  'flex cursor-pointer select-none items-center gap-2.5 px-2.5 py-2 text-sm outline-none',
                  'text-ink-muted data-[highlighted]:bg-rule/[0.08] data-[highlighted]:text-ink',
                  active && 'font-bold text-ink',
                )}
              >
                <StatusDot statusKey={key} />
                <span className="flex-1">{statusLabel(key, typeKey)}</span>
                {active && <Check className="h-3.5 w-3.5" style={{ color: statusInk(key) }} />}
              </DropdownMenu.Item>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
