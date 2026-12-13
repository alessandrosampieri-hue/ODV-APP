import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Profile } from './types'

export function useAthletes(includeInactive = false) {
  const [athletes, setAthletes] = useState<Profile[]>([])
  const reload = useCallback(() => {
    let q = supabase.from('profiles').select('*').eq('role', 'athlete').order('full_name')
    if (!includeInactive) q = q.eq('active', true)
    q.then(({ data }) => setAthletes((data ?? []) as Profile[]))
  }, [includeInactive])
  useEffect(() => { reload() }, [reload])
  return { athletes, reload }
}
export const displayName = (p: Profile) => p.full_name || p.username
