import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { TRAINING_DAYS, addDays, fmt, fmtLong, mondayOf, today, weekday, weekdayName } from '../../lib/dates'
import SessionForm from '../../components/SessionForm'
import WellnessForm from '../../components/WellnessForm'
import PushToggle from '../../components/PushToggle'
import type { BlockSession, Match, TrainingOverride, TrainingSlot } from '../../lib/types'

interface TodayInfo {
  trainings: { time: string; venue: string; note: string | null }[]
  cancelled: { time: string; note: string | null }[]
  workouts: { block: string; label: string }[]
  match: Match | null
}
const hm = (t?: string | null) => (t ? t.slice(0, 5) : '')

export default function AthleteHome() {
  const { profile } = useAuth()
  const t = today()
  const monday = mondayOf(t)
  const isMonday = weekday(t) === 1 // il wellness si compila solo il lunedì
  const [wellnessDone, setWellnessDone] = useState<boolean | null>(null)
  const [info, setInfo] = useState<TodayInfo | null>(null)
  const [late, setLate] = useState(false)
  const [lateDate, setLateDate] = useState(addDays(t, -1))

  useEffect(() => {
    if (!profile) return
    supabase.from('wellness').select('id').eq('athlete_id', profile.id).eq('date', monday).maybeSingle().then(({ data }) => setWellnessDone(!!data))
    ;(async () => {
      const [slots, ovr, match, asg] = await Promise.all([
        supabase.from('training_slots').select('*').eq('weekday', weekday(t)).eq('active', true),
        supabase.from('training_overrides').select('*').eq('date', t),
        supabase.from('matches').select('*').eq('date', t).limit(1).maybeSingle(),
        supabase.from('block_assignments').select('block_id').eq('athlete_id', profile.id),
      ])
      const trainings: TodayInfo['trainings'] = [], cancelled: TodayInfo['cancelled'] = []
      if (slots.error) {
        // calendario non ancora attivo: si usano i giorni fissi
        if (TRAINING_DAYS[weekday(t)]) trainings.push({ time: '', venue: '', note: null })
      } else {
        const o = (ovr.data ?? []) as TrainingOverride[]
        for (const s of (slots.data ?? []) as TrainingSlot[]) {
          const x = o.find((y) => y.slot_id === s.id)
          if (x?.cancelled) cancelled.push({ time: hm(s.time), note: x.note })
          else trainings.push({ time: hm(x?.time ?? s.time), venue: x?.venue ?? s.venue, note: x?.note ?? null })
        }
        for (const x of o.filter((y) => !y.slot_id && !y.cancelled)) trainings.push({ time: hm(x.time), venue: x.venue ?? '', note: x.note })
      }
      const workouts: TodayInfo['workouts'] = []
      const ids = (asg.data ?? []).map((r) => r.block_id)
      if (ids.length) {
        const [{ data: ss }, { data: bs }] = await Promise.all([
          supabase.from('block_sessions').select('*').in('block_id', ids),
          supabase.from('blocks').select('id,name').in('id', ids),
        ])
        for (const s of (ss ?? []) as BlockSession[]) if ((s.dates ?? []).includes(t))
          workouts.push({ block: (bs ?? []).find((b) => b.id === s.block_id)?.name ?? 'Scheda', label: s.label })
      }
      setInfo({ trainings, cancelled, workouts, match: (match.data as Match) ?? null })
    })()
  }, [profile, monday, t])

  if (!profile || !info) return null
  const wellnessToDo = isMonday && wellnessDone === false
  const trainingToday = info.trainings.length > 0 || info.workouts.length > 0
  const nothing = !wellnessToDo && !trainingToday && !info.match && !(isMonday && wellnessDone)
  const lateDays = Array.from({ length: 7 }, (_, i) => addDays(t, -7 + i))

  return (
    <div className="space-y-5">
      <div>
        <div className="text-xs uppercase tracking-wider text-slate-400">Oggi</div>
        <h1 className="text-2xl font-extrabold text-navy-900 capitalize">{fmtLong(t)}</h1>
      </div>

      {info.match && (
        <div className="rounded-2xl bg-navy-950 text-white p-4 flex items-center gap-3">
          <div className="text-3xl">🏐</div>
          <div className="flex-1">
            <div className="text-xs uppercase tracking-wider text-sky-200/80">Partita oggi</div>
            <div className="font-bold">{info.match.home ? 'vs' : '@'} {info.match.opponent}</div>
            {info.match.venue && <div className="text-xs text-white/70">{info.match.venue}</div>}
          </div>
          {info.match.time && <div className="text-xl font-bold">{hm(info.match.time)}</div>}
        </div>
      )}

      {info.cancelled.map((c, i) => (
        <div key={i} className="card bg-rosa-soft/60 text-rosa text-sm font-semibold">Allenamento delle {c.time} annullato{c.note ? ` · ${c.note}` : ''}</div>
      ))}

      {wellnessToDo && <WellnessForm athleteId={profile.id} date={monday} enteredBy={profile.id} onSaved={() => setWellnessDone(true)} />}

      {info.trainings.map((tr, i) => (tr.time || tr.venue) && (
        <div key={i} className="card flex items-center gap-3">
          <div className="text-2xl">🏋️</div>
          <div className="flex-1"><div className="font-bold text-navy-900">Allenamento{tr.time ? ` alle ${tr.time}` : ''}</div><div className="text-sm text-slate-500">{tr.venue}{tr.note ? ` · ${tr.note}` : ''}</div></div>
        </div>
      ))}

      {info.workouts.map((w, i) => (
        <Link key={i} to="/scheda" className="card flex items-center gap-3 bg-gradient-to-r from-sky-soft to-white">
          <div className="text-2xl">📋</div>
          <div className="flex-1"><div className="font-bold text-navy-900">{w.block}</div><div className="text-sm text-slate-500">{w.label} · segna serie e pesi</div></div>
          <span className="text-rosa font-bold">›</span>
        </Link>
      ))}

      {trainingToday && <SessionForm athleteId={profile.id} date={t} enteredBy={profile.id} />}

      {isMonday && wellnessDone && (
        <details className="card">
          <summary className="cursor-pointer font-semibold text-navy-900">Wellness di questa settimana ✓ <span className="text-sm font-normal text-slate-400">(modifica)</span></summary>
          <div className="mt-4"><WellnessForm athleteId={profile.id} date={monday} enteredBy={profile.id} compact /></div>
        </details>
      )}

      {nothing && (
        <div className="card text-center py-10 text-slate-500">
          <div className="text-4xl mb-2">🌿</div>
          <div className="font-semibold text-navy-900">Oggi niente in programma</div>
          <div className="text-sm">Recupera bene. Il calendario completo è nella sezione Calendario.</div>
        </div>
      )}

      <PushToggle userId={profile.id} />

      <div className="pt-2">
        <button className="text-sm text-slate-400 hover:text-sky-brand" onClick={() => setLate(!late)}>{late ? '▾' : '▸'} Ti sei dimenticata di segnare un allenamento?</button>
        {late && (
          <div className="mt-3 space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {lateDays.map((d) => (
                <button key={d} onClick={() => setLateDate(d)} className={`shrink-0 w-12 py-2 rounded-xl text-center ${d === lateDate ? 'bg-rosa text-white' : 'bg-white ring-1 ring-slate-200 text-slate-600'}`}>
                  <div className="text-[10px] uppercase">{weekdayName(d).slice(0, 3)}</div><div className="font-bold">{fmt(d, { day: 'numeric' })}</div>
                </button>
              ))}
            </div>
            <SessionForm athleteId={profile.id} date={lateDate} enteredBy={profile.id} />
          </div>
        )}
      </div>
    </div>
  )
}
