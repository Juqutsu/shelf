import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { motion } from 'framer-motion'
import { X, Plus, Minus, Trash2 } from 'lucide-react'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { statusInk, unitNoun } from '../../lib/types.js'
import { useToast } from '../ui/Toast.jsx'
import { TypeBadge, MetaBadge } from '../ui/Badge.jsx'
import { ProgressBar } from '../ui/ProgressBar.jsx'
import { StatusMenu } from '../ui/StatusMenu.jsx'
import { SectionHead } from '../ui/SectionHead.jsx'

/**
 * The record sheet for a shelved volume: status, progress, your score, private
 * notes, and taking it off the shelf.
 *
 * Progress is the reason anyone opens this, so it gets the largest type on the
 * sheet. Notes commit on blur rather than per keystroke, so typing doesn't write
 * to storage on every character.
 */
export function EntryModal({ entryId, onClose }) {
  const { getEntry, updateProgress, setStatus, setScore, setNotes, removeEntry } = useLibrary()
  const toast = useToast()
  // Read through the store on every render rather than taking a prop: the sheet
  // has to show a score the moment it is clicked, and a status the moment the
  // shelf reclassifies the title under it.
  const live = getEntry(entryId)
  // The sheet has to survive its own exit animation. AnimatePresence keeps this
  // instance mounted after the entry is gone from the store — on a delete, or on
  // a pull from another device that tombstones it — and without a last-known
  // copy the whole sheet would render null and snap away instead of fading.
  const lastSeen = useRef(live)
  if (live) lastSeen.current = live
  const entry = live || lastSeen.current
  const [notesDraft, setNotesDraft] = useState(entry?.notes || '')

  // Keyed on the id, never on the entry object. The sheet now re-renders on
  // every store change, and keying this on `entry` would wipe whatever is being
  // typed the moment anything else on the shelf moves.
  useEffect(() => setNotesDraft(entry?.notes || ''), [entryId])

  // The entry can vanish under an open sheet — a pull from another device can
  // tombstone it. This has to close in an effect: calling a parent's setter
  // during render is a React error. Keyed on `live`, not `entry`: `entry` still
  // holds the last-known copy during the exit animation, but `live` is what
  // actually tells us the entry is gone.
  useEffect(() => {
    if (!live) onClose()
  }, [live, onClose])

  if (!entry) return null

  const ink = statusInk(entry.status)
  const total = entry.totalUnits

  const commitProgress = (value) => {
    const n = Math.max(0, Math.floor(Number(value) || 0))
    updateProgress(entry.id, n)
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal forceMount>
        <Dialog.Overlay asChild forceMount>
          <motion.div
            className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          />
        </Dialog.Overlay>

        <Dialog.Content asChild forceMount>
          <motion.div
            className="fixed inset-0 z-[95] mx-auto my-auto flex h-fit max-h-[92vh] w-[min(94vw,34rem)] flex-col overflow-hidden border border-rule/20 bg-paper-2 shadow-plate"
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            {/* Header: the volume's own status ink runs across the top as a
                printed band, so the sheet is colour-coded to its state. */}
            <div className="relative shrink-0 border-b border-rule/12 px-5 py-4 sm:px-6">
              <span aria-hidden className="ink-shift absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: ink }} />
              <div className="flex gap-4">
                {entry.coverImage ? (
                  <img
                    src={entry.coverImage}
                    alt=""
                    className="h-[104px] w-[70px] shrink-0 object-cover shadow-vol"
                  />
                ) : (
                  <div className="screentone h-[104px] w-[70px] shrink-0 bg-paper-3" />
                )}
                <div className="min-w-0 flex-1 pr-9">
                  <Dialog.Title className="fs-wide text-[19px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ink">
                    {entry.title}
                  </Dialog.Title>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <TypeBadge typeKey={entry.type} />
                    {entry.year && <MetaBadge>{entry.year}</MetaBadge>}
                    {entry.averageScore && <MetaBadge>AVG {entry.averageScore}</MetaBadge>}
                  </div>
                  <div className="mt-3">
                    <StatusMenu
                      value={entry.status}
                      typeKey={entry.type}
                      onChange={(s) => setStatus(entry.id, s)}
                    />
                  </div>
                </div>
              </div>

              <Dialog.Close asChild>
                <button
                  className="absolute right-4 top-4 grid h-8 w-8 place-items-center border border-rule/20 text-ink-muted transition hover:bg-rule/[0.07] hover:text-ink"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </Dialog.Close>
            </div>

            <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-6 sm:px-6">
              <section>
                <SectionHead label={unitNoun(entry.type, true)} />
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => commitProgress(entry.progress - 1)}
                    disabled={entry.progress <= 0}
                    className="grid h-11 w-11 shrink-0 place-items-center border border-rule/20 text-ink transition hover:bg-rule/[0.07] disabled:opacity-25"
                    aria-label="One less"
                  >
                    <Minus className="h-5 w-5" strokeWidth={2.5} />
                  </button>
                  <input
                    type="number"
                    min="0"
                    max={total || undefined}
                    value={entry.progress}
                    onChange={(e) => commitProgress(e.target.value)}
                    aria-label={`${unitNoun(entry.type, true)} read`}
                    className="no-spin tabular h-11 w-24 border border-rule/20 bg-paper-3 text-center text-xl font-bold text-ink outline-none focus:border-riso"
                  />
                  {total ? (
                    <span className="tabular shrink-0 text-sm text-ink-muted">of {total}</span>
                  ) : null}
                  <button
                    onClick={() => commitProgress(entry.progress + 1)}
                    disabled={total ? entry.progress >= total : false}
                    className="grid h-11 w-11 shrink-0 place-items-center text-white transition hover:brightness-110 disabled:opacity-25"
                    style={{ backgroundColor: ink }}
                    aria-label="One more"
                  >
                    <Plus className="h-5 w-5" strokeWidth={2.5} />
                  </button>
                  {total ? (
                    <button
                      onClick={() => commitProgress(total)}
                      className="fs-narrow ml-auto shrink-0 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted underline decoration-rule/30 underline-offset-4 transition hover:text-ink hover:decoration-riso"
                    >
                      Mark finished
                    </button>
                  ) : null}
                </div>
                <ProgressBar
                  value={entry.progress}
                  total={total}
                  statusKey={entry.status}
                  className="mt-4"
                />
              </section>

              <section>
                <SectionHead
                  label="Your score"
                  count={entry.score > 0 ? `${entry.score}/10` : '--'}
                />
                {/* Scores print in the second ink. It appears here and in the
                    charts and nowhere else, which is what makes it read as
                    "this number is yours" rather than as decoration. */}
                <div className="mt-3 flex">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n}
                      onClick={() => setScore(entry.id, entry.score === n ? 0 : n)}
                      aria-label={`Score ${n} out of 10`}
                      aria-pressed={n <= entry.score}
                      className={`tabular -ml-px h-10 flex-1 border text-sm font-bold transition first:ml-0 ${
                        n <= entry.score
                          ? 'border-blue bg-blue text-white'
                          : 'border-rule/20 text-ink-muted hover:bg-rule/[0.07] hover:text-ink'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </section>

              <section>
                <SectionHead label="Notes" />
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  onBlur={() => notesDraft !== entry.notes && setNotes(entry.id, notesDraft)}
                  rows={3}
                  maxLength={5000}
                  placeholder="Where you left off, the arc you loved, who to recommend it to…"
                  className="field mt-3 resize-none text-sm"
                />
              </section>

              <div className="flex justify-end border-t border-rule/12 pt-5">
                <button
                  onClick={() => {
                    removeEntry(entry.id)
                    toast('Taken off the shelf', 'info')
                    onClose()
                  }}
                  className="btn-plain text-sm text-riso-text hover:border-riso"
                >
                  <Trash2 className="h-4 w-4" /> Take off the shelf
                </button>
              </div>
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
