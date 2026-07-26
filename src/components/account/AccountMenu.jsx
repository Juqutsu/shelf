import { useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { MoreHorizontal, Download, LogOut, RefreshCw, LogIn, Settings } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useLibrary } from '../../context/LibraryContext.jsx'
import { useToast } from '../ui/Toast.jsx'
import { SignInDialog } from './SignInDialog.jsx'

const ITEM =
  'flex cursor-pointer select-none items-center gap-2.5 px-2.5 py-2 text-sm text-ink-muted ' +
  'outline-none data-[highlighted]:bg-rule/[0.08] data-[highlighted]:text-ink'

export function AccountMenu({ onOpenSettings }) {
  const { user, signOut } = useAuth()
  const { exportLibrary, resetLocal, pendingCount, syncNow } = useLibrary()
  const toast = useToast()
  const [signInOpen, setSignInOpen] = useState(false)

  const handleSignOut = async () => {
    // Signing out clears the local mirror, so unpushed work would be lost.
    if (pendingCount > 0) {
      const stay = !window.confirm(
        `${pendingCount} change${pendingCount === 1 ? '' : 's'} haven't been uploaded yet. Sign out anyway?`,
      )
      if (stay) return
    }
    try {
      await signOut()
      resetLocal()
      toast('Signed out', 'info')
    } catch (err) {
      toast(err.message || 'Could not sign out. Try again.', 'error')
    }
  }

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            className="grid h-9 w-9 place-items-center border border-rule/20 text-ink-muted transition hover:bg-rule/[0.07] hover:text-ink data-[state=open]:bg-rule/[0.07]"
            aria-label="Account and backup options"
          >
            {user ? <Avatar user={user} /> : <MoreHorizontal size={17} />}
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="z-[80] min-w-[15rem] border border-rule/15 bg-paper-2 p-1 shadow-plate data-[state=open]:animate-ink-in"
          >
            {user ? (
              <>
                <p className="fs-narrow truncate px-2.5 pb-2 pt-1.5 text-[11px] text-ink-muted">
                  {user.email}
                </p>
                <DropdownMenu.Item className={ITEM} onSelect={() => syncNow()}>
                  <RefreshCw className="h-4 w-4" /> Sync now
                </DropdownMenu.Item>
              </>
            ) : (
              <DropdownMenu.Item className={ITEM} onSelect={() => setSignInOpen(true)}>
                <LogIn className="h-4 w-4" /> Sign in
              </DropdownMenu.Item>
            )}

            <DropdownMenu.Separator className="my-1 h-px bg-rule/12" />

            <DropdownMenu.Item className={ITEM} onSelect={onOpenSettings}>
              <Settings className="h-4 w-4" /> Settings
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={ITEM}
              onSelect={() => {
                exportLibrary()
                toast('Backup saved to your downloads', 'success')
              }}
            >
              <Download className="h-4 w-4" /> Export backup
            </DropdownMenu.Item>

            {user && (
              <>
                <DropdownMenu.Separator className="my-1 h-px bg-rule/12" />
                <DropdownMenu.Item className={ITEM} onSelect={handleSignOut}>
                  <LogOut className="h-4 w-4" /> Sign out
                </DropdownMenu.Item>
              </>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} />
    </>
  )
}

/**
 * Avatar from the provider, or a riso initial block when there isn't one.
 *
 * A URL that fails to load falls back to the same block. Having one is not the
 * same as it working: Google's CDN answers 403 for a request whose referrer it
 * doesn't like, and provider URLs expire. Without this the button showed the
 * browser's broken-image glyph, because the old code only checked whether the
 * URL was *present*.
 *
 * `no-referrer` addresses that 403 at the source — these are public images and
 * the CDN is happier when we send no referrer than when we send a localhost one.
 */
function Avatar({ user }) {
  const url = user.user_metadata?.avatar_url
  // Track which URL failed rather than a boolean, so signing into a different
  // account re-tries instead of inheriting the previous one's failure.
  const [failedUrl, setFailedUrl] = useState(null)

  if (url && failedUrl !== url) {
    return (
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(url)}
        className="h-full w-full object-cover"
      />
    )
  }

  const initial = (user.email ?? '?').charAt(0).toUpperCase()
  return (
    <span className="tabular grid h-full w-full place-items-center bg-riso text-[13px] font-bold text-riso-ink">
      {initial}
    </span>
  )
}
