import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { addDays, fmt, mondayOf, today } from '../../lib/dates'
import { weeklyMetrics, wellnessTotal, wellnessZ } from '../../lib/metrics'
import { displayName, useAthletes } from '../../lib/useAthletes'
import type { SessionLog, Wellness } from '../../lib/types'
import { WeeklyLoadChart } from '../../components/Charts'
import BlockAlerts from '../../components/BlockAlerts'
import { ActiveInjuries } from '../../components/InjuryLog'
import { useRole } from '../../lib/auth'

export default function AdminDashboard() {
  const { athletes } = useAthletes()
  const [week, setWeek] = useState(mondayOf(today()))
  const [logs, setLogs] = useState<SessionLog[]>([])
  const [well, setWell] = useState<Wellness[]>([])
  const from = addDays(week, -7 * 11)
  const end = addDays(week, 6)

  useEffect(() => {
    supabase.from('session_logs').select('*').gte('date', from).lte('date', end).then(({ data }) => setLogs((data ?? []) as SessionLog[]))
    supabase.from('wellness').select('*').lte('date', end).then(({ data }) => setWell((data ?? []) as Wellness[]))
  }, [from, end])

  const rows = useMemo(() => athletes.map((a) => {
    const my = logs.filter((l) => l.athlete_id === a.id)
    const wT = weeklyMetrics(my, 'total', week, week)[0]
    const wW = weeklyMetrics(my, 'weights', week, week)[0]
    const myWell = well.filter((w) => w.athlete_id === a.id)
    const z = wellnessZ(myWell)
    const thisWeek = myWell.find((w) => w.date === week)
    const lastZ = z.find((p) => p.date === week)
    const thisWeekLogs = my.filter((l) => l.date >= week && l.date <= end)
    const notes = thisWeekLogs.filter((l) => l.notes && l.notes.trim()).map((l) => ({ date: l.date, text: l.notes! }))
    return { a, wT, wW, compiled: thisWeekLogs.length, wellness: thisWeek ? wellnessTotal(thisWeek) : null, z: lastZ?.z ?? null, flag: lastZ?.flag ?? false, notes }
  }), [athletes, logs, well, week, end])

  const teamTotal = weeklyMetrics(logs, 'total', from, week).map((w) => ({ ...w, load: athletes.length ? Math.round(w.load / athletes.length) : 0 }))
  const teamWeights = weeklyMetrics(logs, 'weights', from, week).map((w) => ({ ...w, load: athletes.length ? Math.round(w.load / athletes.length) : 0 }))
  const alerts = rows.filter((r) => r.flag || r.notes.length)
  const { isAdmin } = useRole()

  return (
    <div className="space-y-5">
      {isAdmin && <BlockAlerts />}
      <ActiveInjuries />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-navy-900">Squadra</h1>
        <div className="flex items-center gap-1">
          <button className="btn-ghost !px-3 !py-1.5" onClick={() => setWeek(addDays(week, -7))}>‹</button>
          <span className="text-sm font-medium w-36 text-center">sett. {fmt(week)} – {fmt(end)}</span>
          <button className="btn-ghost !px-3 !py-1.5" onClick={() => setWeek(addDays(week, 7))}>›</button>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="card ring-rosa/40 bg-rosa-soft/50 space-y-2">
          <h2 className="font-semibold text-rosa">Da guardare</h2>
          {alerts.map((r) => (
            <div key={r.a.id} className="text-sm">
              <Link to={`/atlete/${r.a.id}`} className="font-semibold text-navy-900 underline">{displayName(r.a)}</Link>
              {r.flag && <span className="ml-2 chip bg-rosa text-white">wellness basso 2 settimane</span>}
              {r.notes.map((n) => <div key={n.date} className="text-slate-600">“{n.text}” <span className="text-slate-400">({fmt(n.date)})</span></div>)}
            </div>
          ))}
        </div>
      )}

      <div className="card overflow-x-auto !p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left p-3">Atleta</th>
              <th className="p-3">Sedute</th>
              <th className="p-3">Wellness</th>
              <th className="p-3">Carico tot.</th>
              <th className="p-3">Carico pesi</th>
              <th className="p-3">Monotonia</th>
              <th className="p-3">Strain</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.a.id} className="hover:bg-slate-50">
                <td className="p-3"><Link to={`/atlete/${r.a.id}`} className="font-semibold text-navy-900">{displayName(r.a)}</Link>
                  {r.a.position && <div className="text-xs text-slate-400">{r.a.position}</div>}</td>
                <td className="p-3 text-center">{r.compiled}/3</td>
                <td className="p-3 text-center">
                  {r.wellness === null ? <span className="chip bg-slate-100 text-slate-400">–</span>
                    : <span className={`chip ${r.z !== null && r.z <= -1 ? 'bg-rosa text-white' : 'bg-sky-soft text-sky-brand'}`}>{r.wellness}/25</span>}
                </td>
                <td className="p-3 text-center font-semibold">{r.wT.load}</td>
                <td className="p-3 text-center">{r.wW.load}</td>
                <td className="p-3 text-center">{r.wT.monotony ?? '–'}</td>
                <td className="p-3 text-center">{r.wT.strain ?? '–'}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="p-6 text-center text-slate-400">Nessuna atleta. Aggiungile da “Atlete”.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2 className="font-semibold text-navy-900 mb-2">Carico medio per atleta (ultime 12 settimane)</h2>
        <WeeklyLoadChart total={teamTotal} weights={teamWeights} />
      </div>
    </div>
  )
}
