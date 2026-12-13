import { createClient } from '@supabase/supabase-js'

// Valori pubblici (la publishable key è pensata per stare nel browser).
const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://yxnwkaitksiyjbzstrfs.supabase.co'
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_L5Uv68fmitYt8EZvM9Uoew_kp3hOiec'

export const supabase = createClient(url, key)
export const LOGIN_DOMAIN = 'odv.example.com'
export const usernameToEmail = (u: string) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`

export async function callAdmin<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (error) {
    let msg = error.message
    try {
      const ctx = (error as unknown as { context?: Response }).context
      if (ctx) msg = (await ctx.json()).error ?? msg
    } catch { /* ignore */ }
    throw new Error(msg)
  }
  return data as T
}
