import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, usernameToEmail } from './supabase'
import type { Profile } from './types'

interface AuthCtx {
  session: Session | null
  profile: Profile | null
  profileError: string | null
  loading: boolean
  signIn: (username: string, code: string) => Promise<string | null>
  signOut: () => Promise<void>
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (!data.session) setLoading(false) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setProfile(null); return }
    setLoading(true)
    supabase.from('profiles').select('*').eq('id', session.user.id).single()
      .then(({ data, error }) => { setProfile(data as Profile | null); setProfileError(error ? `${error.code ?? ''} ${error.message}` : null); setLoading(false) })
  }, [session])

  const signIn = async (username: string, code: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password: code.trim() })
    if (!error) return null
    if (/invalid login credentials/i.test(error.message)) return 'Nome utente o codice non corretti'
    return 'Server non raggiungibile in questo momento. Riprova tra poco o avvisa il preparatore.'
  }
  const signOut = async () => { await supabase.auth.signOut() }

  return <Ctx.Provider value={{ session, profile, profileError, loading, signIn, signOut }}>{children}</Ctx.Provider>
}
export const useAuth = () => useContext(Ctx)

/** permessi per ruolo: lo staff vede come l'admin ma non modifica */
export function useRole() {
  const { profile } = useAuth()
  const role = profile?.role ?? 'athlete'
  return { isAdmin: role === 'admin', isStaff: role === 'staff', canViewAll: role === 'admin' || role === 'staff', canEdit: role === 'admin' }
}
