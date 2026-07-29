import { createClient } from '@supabase/supabase-js'

// ---------------------------------------------------------------------------
// The Supabase client singleton. The anon key is meant to ship to browsers —
// row level security, not key secrecy, is what protects the data.
//
// When the env vars are missing the app must still boot as a guest-only local
// tracker, so we export a null client and let callers check first.
// ---------------------------------------------------------------------------

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export function isSupabaseConfigured() {
  return Boolean(url && anonKey)
}

export const supabase = isSupabaseConfigured()
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // OAuth comes back as a full redirect rather than a popup, so the
        // session lands in the URL hash and has to be picked up on load.
        detectSessionInUrl: true,
      },
    })
  : null

if (!isSupabaseConfigured()) {
  console.warn('[supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing. Running local-only.')
}

if (import.meta.env.DEV && supabase) window.__supabase = supabase
