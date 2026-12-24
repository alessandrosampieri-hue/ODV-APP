import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import type { Profile } from '../../lib/types'
import AthleteCharts from '../../components/AthleteCharts'
import TestsView from '../../components/TestsView'
import { displayName } from '../../lib/useAthletes'

export default function AdminAthleteDetail() {
  const { id } = useParams()
  const [p, setP] = useState<Profile | null>(null)
  useEffect(() => { supabase.from('profiles').select('*').eq('id', id!).single().then(({ data }) => setP(data as Profile)) }, [id])
  if (!p) return null
  return (
    <div className="space-y-4">
      <Link to="/" className="text-sm text-sky-brand">‹ Squadra</Link>
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">{displayName(p)}</h1>
          <p className="text-sm text-slate-500">{p.position ?? 'ruolo non indicato'} · @{p.username}</p>
        </div>
        <div className="flex gap-2">
          <Link to={`/atlete/${p.id}/scheda`} className="btn-ghost !py-2 text-sm">Scheda</Link>
          <Link to={`/inserisci?atleta=${p.id}`} className="btn-primary !py-2 text-sm">+ Inserisci dati</Link>
        </div>
      </div>
      <AthleteCharts athleteId={p.id} weeks={16} />
      <h2 className="text-lg font-bold text-navy-900 pt-2">Test</h2>
      <TestsView athleteId={p.id} full />
    </div>
  )
}
