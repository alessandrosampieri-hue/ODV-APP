import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { fmt, today } from '../../lib/dates'
import { dateRange, uid } from '../../lib/blocks'
import type { Block, BlockExercise, BlockSession } from '../../lib/types'

export default function AdminBlocks() {
  const nav = useNavigate()
  const [blocks, setBlocks] = useState<Block[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [ranges, setRanges] = useState<Record<string, [string, string] | null>>({})
  const [f, setF] = useState({ name: '', phase: '' })
  const [err, setErr] = useState('')

  const load = async () => {
    const { data } = await supabase.from('blocks').select('*').order('start_date', { ascending: false })
    setBlocks((data ?? []) as Block[])
    const { data: a } = await supabase.from('block_assignments').select('block_id')
    const c: Record<string, number> = {}
    for (const r of a ?? []) c[r.block_id] = (c[r.block_id] ?? 0) + 1
    setCounts(c)
    const { data: ss } = await supabase.from('block_sessions').select('*')
    const r: Record<string, [string, string] | null> = {}
    for (const b of (data ?? []) as Block[]) r[b.id] = dateRange(((ss ?? []) as BlockSession[]).filter((x) => x.block_id === b.id))
    setRanges(r)
  }
  useEffect(() => { load() }, [])

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('')
    const id = uid()
    const { error } = await supabase.from('blocks').insert({ id, name: f.name, phase: f.phase || null, start_date: today(), weeks: 1 })
    if (error) { setErr(error.message); return }
    await supabase.from('block_sessions').insert([
      { id: uid(), block_id: id, label: 'A – Lunedì (con preparatore)', weekday: 1, dates: [], sort: 0 },
      { id: uid(), block_id: id, label: 'B – Giovedì (da sole)', weekday: 4, dates: [], sort: 1 },
    ])
    nav(`/schede/${id}`)
  }

  const duplicate = async (b: Block) => {
    const id = uid()
    await supabase.from('blocks').insert({ id, name: b.name + ' (copia)', phase: b.phase, start_date: today(), weeks: 1 })
    const { data: ss } = await supabase.from('block_sessions').select('*').eq('block_id', b.id)
    const map: Record<string, string> = {}
    const newSessions = ((ss ?? []) as BlockSession[]).map((s) => { map[s.id] = uid(); return { ...s, id: map[s.id], block_id: id, dates: [] } })
    if (newSessions.length) await supabase.from('block_sessions').insert(newSessions)
    if (newSessions.length) {
      const { data: ex } = await supabase.from('block_exercises').select('*').in('block_session_id', Object.keys(map))
      // le prescrizioni restano in ordine (1ª, 2ª… seduta) ma senza data: si riagganciano quando scegli le nuove date
      const newEx = ((ex ?? []) as BlockExercise[]).map((x) => ({ ...x, id: uid(), block_session_id: map[x.block_session_id], prescriptions: x.prescriptions.map((p) => ({ ...p, date: '' })) }))
      if (newEx.length) await supabase.from('block_exercises').insert(newEx)
    }
    const { data: as } = await supabase.from('block_assignments').select('athlete_id').eq('block_id', b.id)
    if (as?.length) await supabase.from('block_assignments').insert(as.map((a) => ({ block_id: id, athlete_id: a.athlete_id })))
    nav(`/schede/${id}`)
  }

  const t = today()
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy-900">Schede</h1>
      <form onSubmit={create} className="card grid gap-3 md:grid-cols-4 md:items-end">
        <div className="md:col-span-2"><label className="label">Nome scheda</label>
          <input className="input" required value={f.name} placeholder="es. Power – gennaio" onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Fase</label>
          <input className="input" value={f.phase} placeholder="es. Forza, Power, IPE" onChange={(e) => setF({ ...f, phase: e.target.value })} /></div>
        <button className="btn-accent">+ Crea scheda</button>
        {err && <p className="md:col-span-4 text-sm text-rosa">{err}</p>}
        <p className="md:col-span-4 text-xs text-slate-400">Vengono create due sedute (A e B), rinominabili. Le date le scegli dal calendario dentro ogni seduta. Duplica copia esercizi e atlete, ma non le date.</p>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {blocks.map((b) => {
          const r = ranges[b.id]
          const active = !!r && r[0] <= t && t <= r[1]
          return (
            <div key={b.id} className={`card flex items-center gap-3 ${active ? 'ring-2 ring-rosa/50' : ''}`}>
              <Link to={`/schede/${b.id}`} className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-navy-900">{b.name}</span>
                  {active && <span className="chip bg-rosa text-white">in corso</span>}
                </div>
                <div className="text-sm text-slate-500">{b.phase && `${b.phase} · `}{r ? (r[0] === r[1] ? fmt(r[0]) : `${fmt(r[0])} – ${fmt(r[1])}`) : 'date da scegliere'} · {counts[b.id] ?? 0} atlete</div>
              </Link>
              <button className="btn-ghost !py-1.5 text-sm" onClick={() => duplicate(b)}>Duplica</button>
            </div>
          )
        })}
        {!blocks.length && <p className="text-slate-400 text-sm">Nessuna scheda ancora.</p>}
      </div>
    </div>
  )
}
