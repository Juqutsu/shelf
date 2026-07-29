import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AlertTriangle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { useToast } from '../ui/Toast.jsx'
import { SectionHead } from '../ui/SectionHead.jsx'
import { SettingRow } from './SettingRow.jsx'

const CONFIRM_WORD = 'CLEAR'

const DANGER =
  'fs-narrow inline-flex items-center gap-2 border border-riso px-3 py-2 text-[12px] ' +
  'font-bold uppercase tracking-[0.08em] text-riso-text transition hover:bg-riso hover:text-riso-ink'

/**
 * The two irreversible actions, kept apart from everything else and behind
 * confirmation. Clearing goes through tombstones, never a hard delete, so the
 * deletion actually reaches other devices instead of being undone by them.
 */
export function DangerZone() {
  const { user } = useAuth()
  const { clearShelf, resetDevice, pendingCount, count } = useLibrary()
  const toast = useToast()
  const [clearOpen, setClearOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [typed, setTyped] = useState('')

  const handleClear = () => {
    const n = clearShelf()
    setClearOpen(false)
    setTyped('')
    toast(
      user
        ? `Cleared ${n} titles. The deletion syncs on the next connection.`
        : `Cleared ${n} titles.`,
      'info',
    )
  }

  const handleReset = () => {
    // resetDevice, not resetLocal: this runs with the session still live, and
    // the context has to keep the mirror stamped with the account it belongs to.
    resetDevice()
    setResetOpen(false)
    toast(user ? 'Device reset. Your account will restore your shelf.' : 'Device reset.', 'info')
  }

  return (
    <section className="pb-16">
      <SectionHead label="Danger zone" className="mt-8" />
      <div className="mt-2">
        <SettingRow
          label="Clear shelf"
          description={
            user
              ? 'Removes every title here and on your account, on all your devices. Cannot be undone.'
              : 'Removes every title from this device. Cannot be undone.'
          }
          control={
            <button onClick={() => setClearOpen(true)} className={DANGER} disabled={count === 0}>
              <AlertTriangle className="h-4 w-4" /> Clear shelf
            </button>
          }
        />
        <SettingRow
          label="Reset this device"
          description={
            user
              ? 'Clears local data only. Your account keeps your shelf and restores it on the next sync.'
              : 'Clears local data. You are not signed in, so this is permanent.'
          }
          control={
            <button onClick={() => setResetOpen(true)} className={DANGER}>
              <AlertTriangle className="h-4 w-4" /> Reset device
            </button>
          }
        />
      </div>

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={(o) => {
          setClearOpen(o)
          if (!o) setTyped('')
        }}
        title="Clear your whole shelf?"
        body={
          <>
            <p>
              This removes all {count} titles
              {user ? ' from this device and your account, on every device you use' : ' from this device'}.
              It cannot be undone. Export a backup first if you might want them back.
            </p>
            {pendingCount > 0 && (
              <p className="mt-3 text-riso-text">
                {pendingCount} change{pendingCount === 1 ? '' : 's'} {pendingCount === 1 ? 'has' : 'have'} not
                been uploaded yet and will be discarded.
              </p>
            )}
            <p className="mt-4">
              Type <span className="tabular font-bold text-ink">{CONFIRM_WORD}</span> to confirm.
            </p>
            <input
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="tabular mt-2 w-full border border-rule/25 bg-transparent px-3 py-2 text-sm text-ink outline-none focus:border-riso"
              aria-label={`Type ${CONFIRM_WORD} to confirm`}
            />
          </>
        }
        confirmLabel="Clear shelf"
        confirmDisabled={typed !== CONFIRM_WORD}
        onConfirm={handleClear}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset this device?"
        body={
          <>
            <p>
              {user
                ? 'Local data is cleared and pulled fresh from your account. Nothing is deleted from your account.'
                : 'Local data is cleared. You are not signed in, so this cannot be undone.'}
            </p>
            {pendingCount > 0 && (
              <p className="mt-3 text-riso-text">
                {pendingCount} change{pendingCount === 1 ? '' : 's'} {pendingCount === 1 ? 'has' : 'have'} not
                been uploaded yet and will be lost.
              </p>
            )}
          </>
        }
        confirmLabel="Reset device"
        onConfirm={handleReset}
      />
    </section>
  )
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  confirmDisabled = false,
  onConfirm,
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-0 z-[95] mx-auto my-auto flex h-fit max-h-[92vh] w-[min(94vw,28rem)] flex-col overflow-y-auto border border-rule/20 bg-paper-2 p-6 shadow-plate">
          <Dialog.Title className="fs-wide text-[19px] font-extrabold tracking-[-0.02em] text-ink">
            {title}
          </Dialog.Title>
          <Dialog.Description asChild>
            <div className="mt-3 text-sm leading-relaxed text-ink-muted">{body}</div>
          </Dialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close className="fs-narrow border border-rule/20 px-3 py-2 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted transition hover:text-ink">
              Cancel
            </Dialog.Close>
            <button onClick={onConfirm} disabled={confirmDisabled} className={`${DANGER} disabled:opacity-30`}>
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
