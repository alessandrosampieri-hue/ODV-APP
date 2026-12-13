import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { dayPlan, fmtLong, mondayOf, today, weekday } from '../../lib/dates'
import { displayName, useAthletes } from '../../lib/useAthletes'
import SessionForm from '../../components/SessionForm'
import WellnessForm from '../../components/WellnessForm'
import type { SessionLog } from '../../lib/types'

export default function AdminEntry() {
  const { profile } = useAuth()
  const { athletes } = useAthletes()
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'one' | 'all'>(params.get('atleta') ? 'one' : 'all')
  const [date, setDate] = useState(today())
  const [athleteId, setAthleteId] = useState(params.get('atleta') ?? '')

  useEffect(() => { if (!athleteId && athletes.length) setAthleteId(athletes[0].id) }, [athletes, athleteId])
  if (!profile) return null

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy-900">Inserisci dati</h1>
      <div className="card space-y-3">
        <div className="flex gap-2">
          <button className={mode === 'all' ? 'btn-primary flex-1' : 'btn-ghost flex-1'} onClick={() => setMode('all')}>Tutta la squadra</button>
          <button className={mode === 'one' ? 'btn-primary flex-1' : 'btn-ghost flex-1'} onClick={() => setMode('one')}>Una atleta</button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div><label className="label">Data</label><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          {mode === 'one' && (
            <div><label className="label">Atleta</label>
              <select className="input" value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
                {athletes.map((a) => <option key={a.id} value={a.id}>{displayName(a)}</option>)}
              </select>
            </div>
          )}
        </div>
        <p className="text-sm text-slate-500 capitalize">{fmtLong(date)}</p>
      </div>

      {mode === 'one' && athleteId && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="card"><h2 className="font-semibold text-navy-900 mb-3">Seduta</h2>
            <SessionForm athleteId={athleteId} date={date} enteredBy={profile.id} compact /></div>
          <div className="card"><h2 className="font-semibold text-navy-900 mb-3">Wellness (settimana del lunedì {mondayOf(date).slice(8)})</h2>
            <WellnessForm athleteId={athleteId} date={mondayOf(date)} enteredBy={profile.id} compact /></div>
        </div>
      )}

      {mode === 'all' && <TeamGrid date={date} adminId={profile.id} />}
    </div>
  )
}

type Row = Pick<SessionLog, 'rpe_weights' | 'rpe_total' | 'absent' | 'duration_weights' | 'duration_total'> & { exists: boolean }

function TeamGrid({ date, adminId }: { date: string; adminId: string }) {
  const { athletes } = useAthletes()
  const plan = dayPlan(date)
  const [durW, setDurW] = useState<number | ''>(plan.defaultWeights ?? '')
  const [durT, setDurT] = useState<number | ''>('')
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [saved, setSaved] = useState<string>('')

  useEffect(() => {
    setSaved(''); setDurW(dayPlan(date).defaultWeights ?? ''); setDurT('')
    supabase.from('session_logs').select('*').eq('date', date).then(({ data }) => {
      const r: Record<string, Row> = {}
      for (const l of (data ?? []) as SessionLog[]) r[l.athlete_id] = { ...l, exists: true }
      setRows(r)
    })
  }, [date])

  const get = (id: string): Row => rows[id] ?? { rpe_weights: null, rpe_total: null, absent: false, duration_weights: null, duration_total: null, exists: false }
  const upd = (id: string, patch: Partial<Row>) => setRows({ ...rows, [id]: { ...get(id), ...patch } })

  const save = async () => {
    const payload = athletes.map((a) => {
      const r = get(a.id)
      const touched = r.absent || r.rpe_weights !== null || r.rpe_total !== null
      if (!touched) return null
      return {
        athlete_id: a.id, date, absent: r.absent,
        rpe_weights: r.rpe_weights, rpe_total: r.rpe_total,
        duration_weights: r.rpe_weights !== null ? (durW === '' ? r.duration_weights : durW) : null,
        duration_total: r.rpe_total !== null ? (durT === '' ? r.duration_total : durT) : null,
        entered_by: adminId, updated_at: new Date().toISOString(),
      }
    }).filter(Boolean)
    if (!payload.length) { setSaved('Niente da salvare'); return }
    const { error } = await supabase.from('session_logs').upsert(payload as object[], { onConflict: 'athlete_id,date' })
    setSaved(error ? 'Errore: ' + error.message : `✓ Salvate ${payload.length} atlete`)
  }

  const isTraining = [1, 2, 4].includes(weekday(date))
  return (
    <div className="card space-y-4">
      {!isTraining && <p className="text-sm text-amber-600">Attenzione: non è un giorno di allenamento standard.</p>}
      <div className="grid grid-cols-2 gap-3">
        {plan.weights && <div><label className="label">Durata pesi (min) per tutte</label><input className="input" type="number" value={durW} onChange={(e) => setDurW(e.target.value ? +e.target.value : '')} /></div>}
        <div><label className="label">Durata seduta totale (min) per tutte</label><input className="input" type="number" value={durT} onChange={(e) => setDurT(e.target.value ? +e.target.value : '')} /></div>
      </div>
      <p className="text-xs text-slate-500">Lascia vuoto un RPE per non toccare quello che l'atleta ha già inserito. Le righe già compilate dalle atlete sono evidenziate.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase text-slate-500"><tr>
            <th className="text-left py-2">Atleta</th><th>Assente</th>{plan.weights && <th>RPE pesi</th>}<th>RPE totale</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {athletes.map((a) => {
              const r = get(a.id)
              const num = (v: number | null, k: 'rpe_weights' | 'rpe_total') => (
                <input className="input !w-16 !py-1.5 text-center" type="number" min={0} max={10} inputMode="numeric" disabled={r.absent}
                  value={v ?? ''} onChange={(e) => upd(a.id, { [k]: e.target.value === '' ? null : Math.min(10, Math.max(0, +e.target.value)) })} />
              )
              return (
                <tr key={a.id} className={r.exists ? 'bg-sky-soft/50' : ''}>
                  <td className="py-2 font-medium">{displayName(a)}</td>
                  <td className="text-center"><input type="checkbox" className="w-4 h-4 accent-rosa" checked={r.absent} onChange={(e) => upd(a.id, { absent: e.target.checked })} /></td>
                  {plan.weights && <td className="text-center">{num(r.rpe_weights, 'rpe_weights')}</td>}
                  <td className="text-center">{num(r.rpe_total, 'rpe_total')}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-accent flex-1" onClick={save}>Salva per tutte</button>
        {saved && <span className="text-sm font-medium text-emerald-600">{saved}</span>}
      </div>
    </div>
  )
}
