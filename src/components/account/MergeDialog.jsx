import * as Dialog from '@radix-ui/react-dialog'
import { motion } from 'framer-motion'
import { Download } from 'lucide-react'
import { SectionHead } from '../ui/SectionHead.jsx'

/**
 * Shown once, only when both the guest shelf and the account shelf have
 * entries. "Keep only local" is deliberately not offered: it would silently
 * overwrite a populated account, and that is unrecoverable.
 */
export function MergeDialog({ localCount, accountCount, onMerge, onKeepAccount, onExport }) {
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          />
        </Dialog.Overlay>
        <Dialog.Content asChild onEscapeKeyDown={(e) => e.preventDefault()}>
          <motion.div
            className="fixed inset-0 z-[95] mx-auto my-auto h-fit w-[min(94vw,30rem)] border border-rule/20 bg-paper-2 p-6 shadow-plate"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <Dialog.Title className="fs-wide text-[20px] font-extrabold leading-tight text-ink">
              You have two shelves
            </Dialog.Title>
            <Dialog.Description className="mt-3 text-sm leading-relaxed text-ink-muted">
              This device has volumes that aren't in your account yet.
            </Dialog.Description>

            <SectionHead label="Counts" className="mt-6" />
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <div className="border-t-[3px] border-rule/20 pt-2">
                <dt className="eyebrow">On this device</dt>
                <dd className="tabular mt-1 text-2xl font-bold text-ink">{localCount}</dd>
              </div>
              <div className="border-t-[3px] border-riso pt-2">
                <dt className="eyebrow">In your account</dt>
                <dd className="tabular mt-1 text-2xl font-bold text-ink">{accountCount}</dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-col gap-2">
              <button onClick={onMerge} className="btn-riso w-full">
                Merge both shelves
              </button>
              <button onClick={onKeepAccount} className="btn-plain w-full">
                Keep only the account shelf
              </button>
              <button
                onClick={onExport}
                className="fs-narrow mt-1 inline-flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted underline decoration-rule/30 underline-offset-4 transition hover:text-ink hover:decoration-riso"
              >
                <Download className="h-3.5 w-3.5" />
                Download this device's shelf first
              </button>
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
