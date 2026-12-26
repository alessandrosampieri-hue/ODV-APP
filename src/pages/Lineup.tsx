import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmt } from '../lib/dates'
import type { Match, Profile } from '../lib/types'
import { displayName, useAthletes } from '../lib/useAthletes'

interface Row { match_id: string; athlete_id: string; status: 'titolare' | 'entrata'; slot: number | null }

// disposizione sul campo vista da dietro la linea di fondo: rete in alto
const FRONT = [4, 3, 2], BACK = [5, 6, 1]

export default function Lineup() {
  const { id } = useParams()
  const { athletes } = useAthletes()
  const [match, setMatch] = useState<Match | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [pick, setPick] = useState<number | null>(null)
  const [err, setErr] = useState('')

  const load = () => supabase.from('match_lineups').select('*').eq('match_id', id!).then(({ data, error }) => {
    if (error) setErr('Errore di lettura: ' + error.message)
    setRows(((data ?? []) as Row[]).filter((r) => r.status === 'titolare' || r.status === 'entrata'))
  })
  useEffect(() => {
    supabase.from('matches').select('*').eq('id', id!).single().then(({ data }) => setMatch(data as Match))
    load()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  /** nome breve; aggiunge l'iniziale del cognome se due atlete hanno lo stesso nome */
  const short = (p?: Profile) => {
    if (!p) return ''
    const [f, ...rest] = displayName(p).split(' ')
    const dup = athletes.filter((x) => displayName(x).split(' ')[0] === f).length > 1
    return dup && rest.length ? `${f} ${rest[rest.length - 1][0]}.` : f
  }
  const bySlot = (s: number) => athletes.find((a) => a.id === rows.find((r) => r.slot === s)?.athlete_id)
  const starterIds = new Set(rows.filter((r) => r.status === 'titolare').map((r) => r.athlete_id))
  const subIds = new Set(rows.filter((r) => r.status === 'entrata').map((r) => r.athlete_id))

  const fail = (e: { message: string } | null) => { if (e) { setErr('Non salvato: ' + e.message + '. Se sei staff, chiedi all\'admin di eseguire l\'aggiornamento 007.'); load(); return true } return false }

  const place = async (slot: number, athleteId: string | null) => {
    setPick(null); setErr('')
    // libera la posizione
    const cur = rows.find((r) => r.slot === slot)
    if (cur) { if (fail((await supabase.from('match_lineups').delete().match({ match_id: id, athlete_id: cur.athlete_id })).error)) return }
    if (athleteId) {
      if (fail((await supabase.from('match_lineups').delete().match({ match_id: id, athlete_id: athleteId })).error)) return
      if (fail((await supabase.from('match_lineups').insert({ match_id: id, athlete_id: athleteId, status: 'titolare', slot })).error)) return
    }
    load()
  }
  const toggleSub = async (a: Profile) => {
    setErr('')
    const { error } = subIds.has(a.id)
      ? await supabase.from('match_lineups').delete().match({ match_id: id, athlete_id: a.id })
      : await supabase.from('match_lineups').insert({ match_id: id, athlete_id: a.id, status: 'entrata', slot: null })
    if (!fail(error)) load()
  }

  if (!match) return null
  const bench = athletes.filter((a) => !starterIds.has(a.id))

  const Circle = ({ slot, libero = false }: { slot: number; libero?: boolean }) => {
    const p = bySlot(slot)
    return (
      <button onClick={() => setPick(slot)} className="flex flex-col items-center gap-1 group">
        <div className={`w-16 h-16 md:w-20 md:h-20 rounded-full grid place-items-center text-center font-bold shadow-lg ring-4 transition
          ${p ? (libero ? 'bg-rosa text-white ring-white' : 'bg-white text-navy-900 ring-sky-brand') : 'bg-white/20 text-white ring-white/60 border-2 border-dashed border-white'} group-hover:scale-105`}>
          <span className="text-xs md:text-sm leading-tight px-1">{p ? short(p) : '+'}</span>
        </div>
        <span className={`text-[11px] font-semibold ${libero ? 'text-rosa' : 'text-white/90'}`}>{libero ? 'Libero' : `P${slot}`}</span>
      </button>
    )
  }

  return (
    <div className="space-y-4">
      <Link to="/calendario" className="text-sm text-sky-brand">‹ Calendario</Link>
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">{match.home ? 'vs' : '@'} {match.opponent}</h1>
        <p className="text-sm text-slate-500">{fmt(match.date, { weekday: 'long', day: 'numeric', month: 'long' })} · visibile solo a te e allo staff</p>
      </div>
      {err && <p className="card text-sm text-rosa">{err}</p>}

      <div className="font-bold text-navy-900">Sestetto titolare</div>
      <div className="flex items-stretch gap-3">
        <div className="flex-1 rounded-2xl bg-gradient-to-b from-sky-brand to-navy-900 p-3 shadow-inner">
          <div className="h-2 rounded bg-white/80 mb-1" />
          <div className="text-center text-[10px] uppercase tracking-widest text-white/70 mb-3">rete</div>
          <div className="grid grid-cols-3 gap-y-5 justify-items-center pb-3 border-b-2 border-white/40">{FRONT.map((s) => <Circle key={s} slot={s} />)}</div>
          <div className="grid grid-cols-3 gap-y-5 justify-items-center pt-5">{BACK.map((s) => <Circle key={s} slot={s} />)}</div>
        </div>
        <div className="w-24 rounded-2xl bg-navy-950 grid place-items-center p-2">
          <Circle slot={7} libero />
        </div>
      </div>
      <p className="text-xs text-slate-400">Tocca un cerchio per scegliere l'atleta. P1 è la posizione al servizio.</p>

      <div className="font-bold text-navy-900 pt-2">Entrate dalla panchina</div>
      <div className="card !p-0 divide-y divide-slate-100">
        {bench.map((a) => (
          <button key={a.id} onClick={() => toggleSub(a)} className="w-full p-3 flex items-center gap-3 text-left">
            <span className={`w-6 h-6 rounded-md grid place-items-center text-sm ${subIds.has(a.id) ? 'bg-sky-brand text-white' : 'ring-1 ring-slate-300'}`}>{subIds.has(a.id) ? '✓' : ''}</span>
            <span className="flex-1 font-medium">{displayName(a)}</span>
            <span className="text-xs text-slate-400">{a.position ?? ''}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-400">Chi non è titolare e non è segnata come entrata resta in panchina. Si salva tutto a ogni tocco.</p>

      {pick !== null && (
        <div className="fixed inset-0 z-30 bg-navy-950/40 grid place-items-end md:place-items-center p-3" onClick={() => setPick(null)}>
          <div className="card w-full max-w-sm max-h-[75vh] overflow-auto space-y-1" onClick={(e) => e.stopPropagation()}>
            <div className="font-bold text-navy-900 pb-1">{pick === 7 ? 'Libero' : `Posizione P${pick}`}</div>
            {[...athletes].sort((x, y) => { const k = (a: Profile) => ((a.position === 'libero') === (pick === 7) ? 0 : 1); return k(x) - k(y) }).map((a) => {
              const at = rows.find((r) => r.athlete_id === a.id && r.slot)
              return (
                <button key={a.id} onClick={() => place(pick, a.id)} className={`w-full flex items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-50 ${at?.slot === pick ? 'bg-sky-50' : ''}`}>
                  <span className="flex-1">{displayName(a)} <span className="text-xs text-slate-400">{a.position ?? ''}</span></span>
                  {at && <span className="text-xs text-slate-400">{at.slot === 7 ? 'libero' : `P${at.slot}`}</span>}
                </button>
              )
            })}
            {bySlot(pick) && <button onClick={() => place(pick, null)} className="w-full text-sm text-rosa py-2">Svuota posizione</button>}
          </div>
        </div>
      )}
    </div>
  )
}
