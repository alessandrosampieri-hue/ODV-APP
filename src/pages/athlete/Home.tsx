import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { addDays, fmt, mondayOf, today, weekday, weekdayName } from '../../lib/dates'
import SessionForm from '../../components/SessionForm'
import WellnessForm from '../../components/WellnessForm'
import type { Match } from '../../lib/types'

export default function AthleteHome() {
  const { profile } = useAuth()
  const t = today()
  const [date, setDate] = useState(t)
  const [wellnessDone, setWellnessDone] = useState<boolean | null>(null)
  const [nextMatch, setNextMatch] = useState<Match | null>(null)
  const monday = mondayOf(t)
  const isMonday = weekday(t) === 1 // il wellness si compila solo il lunedì

  useEffect(() => {
    if (!profile) return
    supabase.from('wellness').select('id').eq('athlete_id', profile.id).eq('date', monday).maybeSingle()
      .then(({ data }) => setWellnessDone(!!data))
    supabase.from('matches').select('*').gte('date', t).order('date').limit(1).maybeSingle()
      .then(({ data }) => setNextMatch(data as Match | null))
  }, [profile, monday, t])

  if (!profile) return null
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, -6 + i))

  return (
    <div className="space-y-5">
      {nextMatch && (
        <div className="rounded-2xl bg-navy-950 text-white p-4 flex items-center gap-3">
          <div className="text-3xl">🏐</div>
          <div className="flex-1">
            <div className="text-xs uppercase tracking-wider text-sky-200/80">Prossima partita</div>
            <div className="font-bold">{nextMatch.home ? 'vs' : '@'} {nextMatch.opponent}</div>
          </div>
          <div className="text-right text-sm"><div className="font-semibold">{weekdayName(nextMatch.date)}</div><div className="text-white/70">{fmt(nextMatch.date)}</div></div>
        </div>
      )}

      {(
        <Link to="/scheda" className="card flex items-center gap-3 bg-gradient-to-r from-sky-soft to-white">
          <div className="text-2xl">📋</div>
          <div className="flex-1"><div className="font-bold text-navy-900">La tua scheda</div><div className="text-sm text-slate-500">Esercizi, serie e pesi da segnare</div></div>
          <span className="text-rosa font-bold">›</span>
        </Link>
      )}

      {isMonday && wellnessDone === false && (
        <WellnessForm athleteId={profile.id} date={monday} enteredBy={profile.id} onSaved={() => setWellnessDone(true)} />
      )}

      <div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {days.map((d) => (
            <button key={d} onClick={() => setDate(d)}
              className={`shrink-0 w-12 py-2 rounded-xl text-center transition ${d === date ? 'bg-rosa text-white shadow' : 'bg-white ring-1 ring-slate-200 text-slate-600'}`}>
              <div className="text-[10px] uppercase">{weekdayName(d).slice(0, 3)}</div>
              <div className="font-bold">{fmt(d, { day: 'numeric' })}</div>
            </button>
          ))}
        </div>
      </div>

      <SessionForm athleteId={profile.id} date={date} enteredBy={profile.id} />

      {isMonday && wellnessDone && (
        <details className="card">
          <summary className="cursor-pointer font-semibold text-navy-900">Wellness di questa settimana ✓ <span className="text-sm font-normal text-slate-400">(modifica)</span></summary>
          <div className="mt-4"><WellnessForm athleteId={profile.id} date={monday} enteredBy={profile.id} compact /></div>
        </details>
      )}
    </div>
  )
}
