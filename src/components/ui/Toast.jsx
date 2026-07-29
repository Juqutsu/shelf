import { useCallback } from 'react'
import { Toaster, toast as sonner } from 'sonner'
import { CheckCircle2, AlertCircle, Info } from 'lucide-react'

// ---------------------------------------------------------------------------
// Toasts are backed by sonner, which handles the parts that are tedious to get
// right by hand: stacking, hover-to-hold, swipe-to-dismiss, screen-reader
// announcements, and a single render root. The `toast(message, kind)` API from
// the previous hand-rolled version is preserved so no caller had to change.
//
// Visually they are printed slips: a paper plate with a hard status rule down
// the left edge, no blur, no rounded corners.
// ---------------------------------------------------------------------------

const BASE =
  'pointer-events-auto flex w-full items-center gap-2.5 border border-rule/15 bg-paper-2 ' +
  'px-3.5 py-3 text-sm font-semibold text-ink shadow-plate'

export function ToastProvider({ children }) {
  return (
    <>
      {children}
      <Toaster
        position="bottom-right"
        offset={20}
        gap={10}
        duration={2600}
        icons={{
          success: <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--st-COMPLETED)]" />,
          error: <AlertCircle className="h-4 w-4 shrink-0 text-riso-text" />,
          info: <Info className="h-4 w-4 shrink-0 text-blue" />,
        }}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: BASE,
            success: 'border-l-[3px] border-l-[var(--st-COMPLETED)]',
            error: 'border-l-[3px] border-l-riso',
            info: 'border-l-[3px] border-l-blue',
            title: 'fs-narrow leading-snug',
          },
        }}
      />
    </>
  )
}

/**
 * @returns toast(message, kind) where kind is 'success' | 'error' | 'info'
 */
export function useToast() {
  return useCallback((message, kind = 'info') => {
    if (kind === 'success') return sonner.success(message)
    if (kind === 'error') return sonner.error(message)
    return sonner.info(message)
  }, [])
}
