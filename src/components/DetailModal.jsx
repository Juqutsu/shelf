import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { motion } from 'framer-motion'
import { X, Trash2 } from 'lucide-react'
import { fetchDetail } from '../lib/anilist.js'
import { deriveType, bestTitle, STATUS_ORDER, statusInk, statusLabel, unitNoun } from '../lib/types.js'
import { useLibrary } from '../context/LibraryContext.jsx'
import { useToast } from './ui/Toast.jsx'
import { TypeBadge, MetaBadge, ScoreBadge } from './ui/Badge.jsx'
import { StatusDot } from './ui/StatusRibbon.jsx'
import { SectionHead } from './ui/SectionHead.jsx'
import { Skeleton } from './ui/Skeleton.jsx'

// Strip AniList's <br>/<i> markup for clean plain text.
function cleanDescription(html) {
  if (!html) return ''
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// Format only tells you something for anime (TV / Movie / OVA…). For comics the
// origin stamp already says it, so we drop the redundant "MANGA".
function animeFormat(detail, typeKey) {
  if (typeKey !== 'ANIME' || !detail.format) return null
  return detail.format.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function prettyStatus(s) {
  return String(s)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

/**
 * The jacket sheet for a search result — everything you need to decide whether
 * this goes on the shelf.
 *
 * The banner is printed rather than photographed: the artwork is reduced to
 * greyscale, tinted with the single riso ink and overlaid with screentone, so a
 * thousand different key visuals all arrive on the page in the same two colours
 * instead of each dragging its own palette in with it.
 */
export function DetailModal({ media, onClose }) {
  const { hasEntry, getEntry, addEntry, removeEntry } = useLibrary()
  const toast = useToast()
  const [detail, setDetail] = useState(media)
  const [loading, setLoading] = useState(false)

  const isJikan = media?.source === 'jikan' || String(media?.id).startsWith('mal-')

  // Fetch full detail for AniList titles; Jikan results already carry it.
  useEffect(() => {
    if (!media || isJikan) return
    let alive = true
    const controller = new AbortController()
    setLoading(true)
    fetchDetail(media.id, controller.signal)
      .then((full) => {
        if (alive && full) setDetail(full)
      })
      .catch(() => {
        /* keep the summary we already have */
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
      controller.abort()
    }
  }, [media, isJikan])

  if (!media) return null

  const typeKey = deriveType(detail)
  const inLibrary = hasEntry(media.id)
  const entry = getEntry(media.id)
  const total = typeKey === 'ANIME' ? detail.episodes : detail.chapters
  const banner = detail.bannerImage
  const description = cleanDescription(detail.description)
  const fmt = animeFormat(detail, typeKey)
  const year = detail.seasonYear || detail.startDate?.year

  const handleAdd = (status) => {
    addEntry(detail, status)
    toast(`Shelved as ${statusLabel(status, typeKey)}`, 'success')
    onClose()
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
            className="fixed inset-0 z-[95] mx-auto my-auto flex h-fit max-h-[92vh] w-[min(94vw,44rem)] flex-col overflow-hidden border border-rule/20 bg-paper-2 shadow-plate"
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            {/* Printed banner */}
            <div className="relative h-36 w-full shrink-0 overflow-hidden bg-paper-3 sm:h-44">
              {banner && (
                <img
                  src={banner}
                  alt=""
                  className="h-full w-full object-cover opacity-60 grayscale contrast-125"
                />
              )}
              <span
                aria-hidden
                className="absolute inset-0 bg-riso opacity-25 mix-blend-color"
              />
              <span aria-hidden className="screentone absolute inset-0 opacity-70" />
              <span
                aria-hidden
                className="absolute inset-0 bg-gradient-to-t from-paper-2 via-paper-2/40 to-transparent"
              />

              <Dialog.Close asChild>
                <button
                  className="absolute right-3 top-3 grid h-9 w-9 place-items-center border border-rule/25 bg-paper-2/85 text-ink transition hover:bg-paper-2"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </Dialog.Close>
            </div>

            {/* Jacket header — cover overlapping the banner.
                Lives outside the scroll container on purpose: a scrolling box
                clips both axes, so the pulled-up cover would lose its top. */}
            <div className="relative z-10 -mt-16 flex shrink-0 gap-4 px-5 sm:-mt-20 sm:gap-5 sm:px-7">
              <img
                src={detail.coverImage?.extraLarge || detail.coverImage?.large}
                alt=""
                className="w-[104px] shrink-0 object-cover shadow-vol-lift ring-1 ring-rule/20 sm:w-[124px]"
              />
              <div className="min-w-0 flex-1 self-end pb-1">
                <Dialog.Title className="fs-wide text-[22px] font-extrabold leading-[1.05] tracking-[-0.025em] text-ink sm:text-[27px]">
                  {bestTitle(detail.title)}
                </Dialog.Title>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <TypeBadge typeKey={typeKey} />
                  {fmt && <MetaBadge>{fmt}</MetaBadge>}
                  {year && <MetaBadge>{year}</MetaBadge>}
                  {detail.status && <MetaBadge>{prettyStatus(detail.status)}</MetaBadge>}
                  <ScoreBadge score={detail.averageScore} />
                </div>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-7">
              <p className="tabular mt-4 text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                {total
                  ? `${total} ${unitNoun(typeKey, total !== 1)}`
                  : `${unitNoun(typeKey, true)} · count unknown`}
              </p>

              <SectionHead label="Synopsis" className="mt-6" />
              <div className="mt-3 max-h-44 overflow-y-auto pr-1">
                {loading && !description ? (
                  <div className="space-y-2">
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                ) : (
                  <Dialog.Description asChild>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-ink-muted">
                      {description || 'AniList has no synopsis for this one.'}
                    </p>
                  </Dialog.Description>
                )}
              </div>

              {detail.genres?.length > 0 && (
                <>
                  <SectionHead label="Genres" className="mt-6" />
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {detail.genres.map((g) => (
                      <span
                        key={g}
                        className="fs-narrow border border-rule/18 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </>
              )}

              <SectionHead label={inLibrary ? 'On your shelf' : 'Shelve it'} className="mt-7" />
              {inLibrary ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <StatusDot statusKey={entry.status} />
                    {statusLabel(entry.status, typeKey)}
                    <span className="tabular font-normal text-ink-muted">
                      · {entry.progress}
                      {entry.totalUnits ? `/${entry.totalUnits}` : ''}
                    </span>
                  </span>
                  <button
                    onClick={() => {
                      removeEntry(media.id)
                      toast('Taken off the shelf', 'info')
                    }}
                    className="btn-plain text-sm text-riso-text hover:border-riso"
                  >
                    <Trash2 className="h-4 w-4" /> Take off the shelf
                  </button>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {STATUS_ORDER.map((key) => (
                    <button
                      key={key}
                      onClick={() => handleAdd(key)}
                      className="fs-narrow inline-flex items-center gap-2 border border-rule/20 px-3 py-2 text-[12px] font-bold uppercase tracking-[0.08em] text-ink transition hover:bg-rule/[0.07]"
                      style={{ borderLeft: `3px solid ${statusInk(key)}` }}
                    >
                      {statusLabel(key, typeKey)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
