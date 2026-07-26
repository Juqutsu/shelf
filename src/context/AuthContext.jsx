import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabase.js'

// ---------------------------------------------------------------------------
// Identity only. Everything about syncing data lives in LibraryContext, which
// is the context that actually owns the data.
//
// `status` distinguishes 'signed-out' from 'expired' because the two must be
// handled differently downstream: signing out clears the local mirror, an
// expired session must never touch it. A dropped token refresh is not a reason
// to lose someone's shelf.
// ---------------------------------------------------------------------------

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [status, setStatus] = useState(isSupabaseConfigured() ? 'loading' : 'signed-out')
  // supabase-js emits SIGNED_OUT both for an explicit signOut() call and for a
  // rejected refresh token, so this flag is the only way to tell them apart.
  const userInitiatedSignOut = useRef(false)

  useEffect(() => {
    if (!supabase) return

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null)
      setStatus(data.session ? 'signed-in' : 'signed-out')
    })

    // The single place the app learns about session changes: the OAuth redirect
    // coming back, silent token refreshes, and sign-out all arrive here.
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next ?? null)
      if (event === 'SIGNED_OUT') {
        setStatus(userInitiatedSignOut.current ? 'signed-out' : 'expired')
        userInitiatedSignOut.current = false
      } else if (next) {
        setStatus('signed-in')
      } else {
        setStatus('expired')
      }
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  const signInWithProvider = useCallback(async (provider) => {
    if (!supabase) throw new Error('Sign-in is unavailable: Supabase is not configured.')
    // A full redirect rather than a popup — popups are unreliable on mobile.
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    })
    if (error) throw error
  }, [])

  const signInWithMagicLink = useCallback(async (email) => {
    if (!supabase) throw new Error('Sign-in is unavailable: Supabase is not configured.')
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) throw error
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    userInitiatedSignOut.current = true
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }, [])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      status,
      isConfigured: isSupabaseConfigured(),
      signInWithProvider,
      signInWithMagicLink,
      signOut,
    }),
    [session, status, signInWithProvider, signInWithMagicLink, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
