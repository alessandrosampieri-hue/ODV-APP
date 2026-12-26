import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import type { Profile } from '../../lib/types'
import AthleteCharts from '../../components/AthleteCharts'
import TestsView from '../../components/TestsView'
import { displayName } from '../../lib/useAthletes'
import Avatar from '../../components/Avatar'
import { InjuryLog } from '../../components/InjuryLog'
import { useRole } from '../../lib/auth'

export default function AdminAthleteDetail() {
  const { id } = useParams()
  const [p, setP] = useState<Profile | null>(null)
  const { canEdit } = useRole()
  const load = () => supabase.from('profiles').select('*').eq('id', id!).single().then(({ data }) => setP(data as Profile))
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return null
  return (
    <div className="space-y-4">
      <Link to="/" className="text-sm text-sky-brand">‹ Squadra</Link>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar p={p} size={72} editable={canEdit} onChange={load} />
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold text-navy-900">{displayName(p)}</h1>
          <p className="text-sm text-slate-500">{p.position ?? 'ruolo non indicato'} · @{p.username}</p>
        </div>
        {canEdit && <div className="flex gap-2">
          <Link to={`/atlete/${p.id}/scheda`} className="btn-ghost !py-2 text-sm">Scheda</Link>
          <Link to={`/inserisci?atleta=${p.id}`} className="btn-primary !py-2 text-sm">+ Inserisci dati</Link>
        </div>}
      </div>
      <AthleteCharts athleteId={p.id} weeks={16} />
      <InjuryLog athleteId={p.id} />
      <h2 className="text-lg font-bold text-navy-900 pt-2">Test</h2>
      <TestsView athleteId={p.id} full />
    </div>
  )
}
