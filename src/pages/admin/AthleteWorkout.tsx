import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import WorkoutView from '../../components/WorkoutView'
import { displayName } from '../../lib/useAthletes'
import type { Profile } from '../../lib/types'

export default function AdminAthleteWorkout() {
  const { id, blockId } = useParams()
  const [q] = useSearchParams()
  const [p, setP] = useState<Profile | null>(null)
  useEffect(() => { supabase.from('profiles').select('*').eq('id', id!).single().then(({ data }) => setP(data as Profile)) }, [id])
  return (
    <div className="space-y-3">
      <Link to={blockId ? `/schede/${blockId}` : `/atlete/${id}`} className="text-sm text-sky-brand">‹ Indietro</Link>
      {p && <h1 className="text-xl font-extrabold text-navy-900">Scheda di {displayName(p)}</h1>}
      <WorkoutView athleteId={id!} isAdmin blockId={blockId} initialWeek={q.get('w') ? +q.get('w')! : undefined} initialSession={q.get('s') ?? undefined} />
    </div>
  )
}
