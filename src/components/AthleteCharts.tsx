import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { addDays, fmt, mondayOf, today } from '../lib/dates'
import { sessionLoad, weeklyMetrics, wellnessZ } from '../lib/metrics'
import type { SessionLog, Wellness } from '../lib/types'
import { MonotonyStrainChart, WeeklyLoadChart, WellnessChart, type TeamWeek } from './Charts'

export default function AthleteCharts({ athleteId, weeks = 12 }: { athleteId: string; weeks?: number }) {
  const [logs, setLogs] = useState<SessionLog[]>([])
  const [well, setWell] = useState<Wellness[]>([])
  const [team, setTeam] = useState<TeamWeek[] | undefined>(undefined)
  const to = mondayOf(today())
  const from = addDays(to, -7 * (weeks - 1))

  useEffect(() => {
    supabase.from('session_logs').select('*').eq('athlete_id', athleteId).gte('date', from).order('date')
      .then(({ data }) => setLogs((data ?? []) as SessionLog[]))
    supabase.from('wellness').select('*').eq('athlete_id', athleteId).order('date')
      .then(({ data }) => setWell((data ?? []) as Wellness[]))
    supabase.rpc('team_weekly_load', { p_from: from, p_to: addDays(to, 6) })
      .then(({ data, error }) => setTeam(error ? undefined : ((data ?? []) as TeamWeek[]).map((t) => ({ ...t, avg_total: Number(t.avg_total), avg_weights: Number(t.avg_weights) }))))
  }, [athleteId, from, to])

  const total = weeklyMetrics(logs, 'total', from, to)
  const weights = weeklyMetrics(logs, 'weights', from, to)
  const wz = wellnessZ(well)
  const last = total[total.length - 1]

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Carico settimana" value={last?.load ?? 0} unit="UA" sub={team?.find((t) => t.week === last?.week) ? `squadra ${team.find((t) => t.week === last?.week)!.avg_total}` : undefined} />
        <Stat label="Monotonia" value={last?.monotony ?? '–'} />
        <Stat label="Strain" value={last?.strain ?? '–'} />
      </div>
      <div className="card">
        <h3 className="font-semibold text-navy-900">Carico settimanale (sRPE)</h3>
        {team && <p className="text-xs text-slate-500 mb-2">La linea tratteggiata è la media della squadra.</p>}
        <WeeklyLoadChart total={total} weights={weights} team={team} />
      </div>
      <div className="card">
        <h3 className="font-semibold text-navy-900">Monotonia e strain</h3>
        <p className="text-xs text-slate-500 mb-2">Monotonia alta = carichi tutti uguali nella settimana. Strain = carico × monotonia.</p>
        <MonotonyStrainChart data={total} />
      </div>
      <div className="card">
        <h3 className="font-semibold text-navy-900 mb-2">Wellness</h3>
        {wz.length ? <WellnessChart data={wz} /> : <p className="text-sm text-slate-400">Nessun dato ancora.</p>}
      </div>
      <div className="card">
        <h3 className="font-semibold text-navy-900 mb-2">Ultime sedute</h3>
        <ul className="divide-y divide-slate-100">
          {[...logs].reverse().slice(0, 10).map((l) => (
            <li key={l.date} className="py-2 flex items-center justify-between text-sm">
              <span className="text-slate-600">{fmt(l.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              {l.absent ? <span className="chip bg-slate-100 text-slate-500">assente</span> : (
                <span className="flex gap-2">
                  {l.rpe_weights !== null && <span className="chip bg-rosa-soft text-rosa">pesi {l.rpe_weights} · {sessionLoad(l, 'weights')} UA</span>}
                  {l.rpe_total !== null && <span className="chip bg-sky-soft text-sky-brand">tot {l.rpe_total} · {sessionLoad(l, 'total')} UA</span>}
                </span>
              )}
            </li>
          ))}
          {!logs.length && <li className="text-sm text-slate-400 py-2">Nessuna seduta registrata.</li>}
        </ul>
      </div>
    </div>
  )
}

function Stat({ label, value, unit, sub }: { label: string; value: number | string; unit?: string; sub?: string }) {
  return (
    <div className="card !p-3">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-xl font-extrabold text-navy-900">{value}<span className="text-xs font-medium text-slate-400 ml-1">{unit}</span></div>
      {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
    </div>
  )
}
