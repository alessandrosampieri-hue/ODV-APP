import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmt } from '../lib/dates'
import type { LineupRow, LineupStatus, Match } from '../lib/types'
import { displayName, useAthletes } from '../lib/useAthletes'

const OPTS: { k: LineupStatus | ''; label: string; cls: string }[] = [
  { k: 'titolare', label: 'Titolare', cls: 'bg-navy-900 text-white' },
  { k: 'entrata', label: 'Entrata', cls: 'bg-sky-brand text-white' },
  { k: 'panchina', label: 'Panchina', cls: 'bg-slate-300 text-slate-800' },
  { k: '', label: '–', cls: 'bg-white text-slate-500 ring-1 ring-slate-200' },
]

export default function Lineup() {
  const { id } = useParams()
  const { athletes } = useAthletes()
  const [match, setMatch] = useState<Match | null>(null)
  const [rows, setRows] = useState<Record<string, LineupStatus>>({})
  const [err, setErr] = useState('')
  useEffect(() => {
    supabase.from('matches').select('*').eq('id', id!).single().then(({ data }) => setMatch(data as Match))
    supabase.from('match_lineups').select('*').eq('match_id', id!).then(({ data }) =>
      setRows(Object.fromEntries(((data ?? []) as LineupRow[]).map((r) => [r.athlete_id, r.status]))))
  }, [id])

  const set = async (a: string, s: LineupStatus | '') => {
    const prev = rows[a]
    const next = { ...rows }; if (s) next[a] = s; else delete next[a]
    setRows(next); setErr('')
    const { error } = s
      ? await supabase.from('match_lineups').upsert({ match_id: id, athlete_id: a, status: s }, { onConflict: 'match_id,athlete_id' })
      : await supabase.from('match_lineups').delete().match({ match_id: id, athlete_id: a })
    if (error) { setErr('Non salvato: ' + error.message); setRows({ ...rows, ...(prev ? { [a]: prev } : {}) }) }
  }
  if (!match) return null
  const n = (s: LineupStatus) => Object.values(rows).filter((x) => x === s).length
  return (
    <div className="space-y-4">
      <Link to="/calendario" className="text-sm text-sky-brand">‹ Calendario</Link>
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">{match.home ? 'vs' : '@'} {match.opponent}</h1>
        <p className="text-sm text-slate-500">{fmt(match.date, { weekday: 'long', day: 'numeric', month: 'long' })} · formazione visibile solo a te e allo staff</p>
      </div>
      <div className="flex gap-2 text-sm">
        <span className="rounded-full bg-navy-900 text-white px-3 py-1">Titolari {n('titolare')}</span>
        <span className="rounded-full bg-sky-brand text-white px-3 py-1">Entrate {n('entrata')}</span>
        <span className="rounded-full bg-slate-200 px-3 py-1">Panchina {n('panchina')}</span>
      </div>
      {err && <p className="text-sm text-rosa">{err}</p>}
      <div className="card !p-0 divide-y divide-slate-100">
        {athletes.map((a) => (
          <div key={a.id} className="p-2.5 flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-32"><div className="font-semibold text-navy-900">{displayName(a)}</div><div className="text-xs text-slate-400">{a.position ?? ''}</div></div>
            <div className="flex gap-1">
              {OPTS.map((o) => (
                <button key={o.k} onClick={() => set(a.id, o.k)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${(rows[a.id] ?? '') === o.k ? o.cls : 'bg-slate-50 text-slate-400'}`}>{o.label}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400">Si salva a ogni tocco. "Entrata" = è entrata dalla panchina durante la partita.</p>
    </div>
  )
}
