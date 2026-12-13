import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { fmt, mondayOf, today } from '../../lib/dates'
import { blockEnd, uid } from '../../lib/blocks'
import type { Block, BlockExercise, BlockSession } from '../../lib/types'

export default function AdminBlocks() {
  const nav = useNavigate()
  const [blocks, setBlocks] = useState<Block[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [f, setF] = useState({ name: '', phase: '', start_date: mondayOf(today()), weeks: 4 })
  const [err, setErr] = useState('')

  const load = async () => {
    const { data } = await supabase.from('blocks').select('*').order('start_date', { ascending: false })
    setBlocks((data ?? []) as Block[])
    const { data: a } = await supabase.from('block_assignments').select('block_id')
    const c: Record<string, number> = {}
    for (const r of a ?? []) c[r.block_id] = (c[r.block_id] ?? 0) + 1
    setCounts(c)
  }
  useEffect(() => { load() }, [])

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('')
    const id = uid()
    const { error } = await supabase.from('blocks').insert({ id, ...f, start_date: mondayOf(f.start_date), phase: f.phase || null })
    if (error) { setErr(error.message); return }
    await supabase.from('block_sessions').insert([
      { id: uid(), block_id: id, label: 'A – Lunedì (con preparatore)', weekday: 1, sort: 0 },
      { id: uid(), block_id: id, label: 'B – Giovedì (da sole)', weekday: 4, sort: 1 },
    ])
    nav(`/schede/${id}`)
  }

  const duplicate = async (b: Block) => {
    const start = prompt('Data di inizio della nuova scheda (AAAA-MM-GG, un lunedì):', mondayOf(today()))
    if (!start) return
    const id = uid()
    await supabase.from('blocks').insert({ id, name: b.name + ' (copia)', phase: b.phase, start_date: mondayOf(start), weeks: b.weeks })
    const { data: ss } = await supabase.from('block_sessions').select('*').eq('block_id', b.id)
    const map: Record<string, string> = {}
    const newSessions = ((ss ?? []) as BlockSession[]).map((s) => { map[s.id] = uid(); return { ...s, id: map[s.id], block_id: id } })
    if (newSessions.length) await supabase.from('block_sessions').insert(newSessions)
    if (newSessions.length) {
      const { data: ex } = await supabase.from('block_exercises').select('*').in('block_session_id', Object.keys(map))
      const newEx = ((ex ?? []) as BlockExercise[]).map((x) => ({ ...x, id: uid(), block_session_id: map[x.block_session_id] }))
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
      <form onSubmit={create} className="card grid gap-3 md:grid-cols-5 md:items-end">
        <div className="md:col-span-2"><label className="label">Nome scheda</label>
          <input className="input" required value={f.name} placeholder="es. Power – gennaio" onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Fase</label>
          <input className="input" value={f.phase} placeholder="es. Forza, Power, IPE" onChange={(e) => setF({ ...f, phase: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label">Inizio</label><input type="date" className="input" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
          <div><label className="label">Settimane</label><input type="number" min={1} max={8} className="input" value={f.weeks} onChange={(e) => setF({ ...f, weeks: +e.target.value })} /></div>
        </div>
        <button className="btn-accent">+ Crea scheda</button>
        {err && <p className="md:col-span-5 text-sm text-rosa">{err}</p>}
        <p className="md:col-span-5 text-xs text-slate-400">La data di inizio viene portata al lunedì. Vengono create due sedute: A (lunedì) e B (giovedì), modificabili.</p>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {blocks.map((b) => {
          const active = b.start_date <= t && t <= blockEnd(b)
          return (
            <div key={b.id} className={`card flex items-center gap-3 ${active ? 'ring-2 ring-rosa/50' : ''}`}>
              <Link to={`/schede/${b.id}`} className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-navy-900">{b.name}</span>
                  {active && <span className="chip bg-rosa text-white">in corso</span>}
                </div>
                <div className="text-sm text-slate-500">{b.phase && `${b.phase} · `}{fmt(b.start_date)} – {fmt(blockEnd(b))} · {b.weeks} sett. · {counts[b.id] ?? 0} atlete</div>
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
