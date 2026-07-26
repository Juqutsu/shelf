import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { motion } from 'framer-motion'
import { X, Mail, ArrowRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../ui/Toast.jsx'

/**
 * Provider marks are set monochrome in ink rather than in brand colours. Google's
 * guidelines prefer their coloured mark; colour here would break the two-ink
 * system the whole app is built on. A deliberate trade for a personal project.
 */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M12 11v2.8h4c-.2 1-1.3 3-4 3a4.4 4.4 0 0 1 0-8.8c1.4 0 2.3.6 2.8 1.1l1.9-1.9A7 7 0 1 0 12 19c4 0 6.7-2.8 6.7-6.8 0-.5 0-.8-.1-1.2H12z" />
    </svg>
  )
}

function DiscordMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M19.3 5.4A16 16 0 0 0 15.4 4l-.3.6a12 12 0 0 1 3.4 1.7 12.5 12.5 0 0 0-10.9 0A12 12 0 0 1 11 4.6L8.6 4a16 16 0 0 0-3.9 1.4C2.2 9.1 1.5 12.7 1.9 16.2A16 16 0 0 0 6.7 18l1-1.4a10 10 0 0 1-1.6-.8l.4-.3a11.4 11.4 0 0 0 9.8 0l.4.3a10 10 0 0 1-1.6.8l1 1.4a16 16 0 0 0 4.8-1.8c.5-4-.6-7.6-2.6-10.8zM8.7 14.2c-.9 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2zm6.6 0c-1 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2z" />
    </svg>
  )
}

export function SignInDialog({ open, onOpenChange }) {
  const { signInWithProvider, signInWithMagicLink, isConfigured } = useAuth()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  const provider = async (name) => {
    try {
      await signInWithProvider(name)
    } catch (err) {
      toast(err.message || `Could not reach ${name}. Try again.`, 'error')
    }
  }

  const magicLink = async (e) => {
    e.preventDefault()
    if (!email.trim()) return
    setSending(true)
    try {
      await signInWithMagicLink(email.trim())
      setSent(true)
    } catch (err) {
      toast(err.message || 'Could not send the link. Check the address.', 'error')
    } finally {
      setSending(false)
    }
  }

  const row =
    'flex w-full items-center gap-3 border border-rule/20 px-4 py-3 text-left text-sm ' +
    'font-semibold text-ink transition hover:bg-rule/[0.07] hover:border-rule/40'

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          />
        </Dialog.Overlay>
        <Dialog.Content asChild>
          <motion.div
            className="fixed inset-0 z-[95] mx-auto my-auto h-fit w-[min(94vw,26rem)] border border-rule/20 bg-paper-2 p-6 shadow-plate"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <Dialog.Close asChild>
              <button
                className="absolute right-4 top-4 grid h-8 w-8 place-items-center border border-rule/20 text-ink-muted transition hover:bg-rule/[0.07] hover:text-ink"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </Dialog.Close>

            <Dialog.Title className="fs-wide pr-10 text-[22px] font-extrabold leading-tight text-ink">
              Keep your shelf
            </Dialog.Title>
            <Dialog.Description className="mt-3 text-sm leading-relaxed text-ink-muted">
              Sign in and your shelf follows you to every device. Everything here stays yours —
              nothing is shared.
            </Dialog.Description>

            {!isConfigured ? (
              <p className="mt-6 border-l-[3px] border-l-riso bg-rule/[0.05] px-3 py-2 text-sm text-ink-muted">
                Accounts aren't configured on this build. The shelf keeps working on this device.
              </p>
            ) : sent ? (
              <p className="mt-6 border-l-[3px] border-l-[var(--st-COMPLETED)] bg-rule/[0.05] px-3 py-3 text-sm text-ink">
                Link sent to {email}. Open it on this device to finish signing in.
              </p>
            ) : (
              <div className="mt-6 space-y-2">
                <button onClick={() => provider('google')} className={row}>
                  <GoogleMark /> Continue with Google
                </button>
                <button onClick={() => provider('discord')} className={row}>
                  <DiscordMark /> Continue with Discord
                </button>

                <form onSubmit={magicLink} className="flex gap-2 pt-2">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="field py-2.5 pl-9 text-sm"
                    />
                  </div>
                  <button type="submit" disabled={sending} className="btn-riso shrink-0 px-3">
                    <ArrowRight className="h-4 w-4" />
                    <span className="sr-only">Send sign-in link</span>
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
