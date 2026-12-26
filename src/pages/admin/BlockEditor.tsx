import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { fmt } from '../../lib/dates'
import CalendarPicker from '../../components/CalendarPicker'
import { dateRange, defaultOccurrence, occurrences, SECTIONS, uid } from '../../lib/blocks'
import { displayName, useAthletes } from '../../lib/useAthletes'
import type { Block, BlockExercise, BlockSession, ExerciseLog, Prescription } from '../../lib/types'
import { today } from '../../lib/dates'

type Tab = 'scheda' | 'atlete' | 'registro'

export default function BlockEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const [tab, setTab] = useState<Tab>('scheda')
  const [block, setBlock] = useState<Block | null>(null)
  const [sessions, setSessions] = useState<BlockSession[]>([])
  const [exercises, setExercises] = useState<BlockExercise[]>([])
  const [removedEx, setRemovedEx] = useState<string[]>([])
  const [removedSes, setRemovedSes] = useState<string[]>([])
  const [activeSes, setActiveSes] = useState<string>('')
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState('')
  const [matchDays, setMatchDays] = useState<Record<string, string>>({})
  useEffect(() => {
    supabase.from('matches').select('date, opponent').then(({ data }) =>
      setMatchDays(Object.fromEntries((data ?? []).map((m) => [m.date, 'Partita vs ' + m.opponent]))))
  }, [])

  const load = async () => {
    const { data: b } = await supabase.from('blocks').select('*').eq('id', id!).single()
    setBlock(b as Block)
    const { data: ss } = await supabase.from('block_sessions').select('*').eq('block_id', id!).order('sort')
    const s = (ss ?? []) as BlockSession[]
    setSessions(s); setActiveSes((cur) => cur || s[0]?.id || '')
    if (s.length) {
      const { data: ex } = await supabase.from('block_exercises').select('*').in('block_session_id', s.map((x) => x.id)).order('sort')
      setExercises((ex ?? []) as BlockExercise[])
    }
    setRemovedEx([]); setRemovedSes([]); setDirty(false)
  }
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!block) return null
  const sesOf = (e: BlockExercise) => sessions.find((x) => x.id === e.block_session_id)
  /** una prescrizione per ogni data della seduta (quelle senza data, da una copia, si agganciano in ordine) */
  const presc = (e: BlockExercise, dates = sesOf(e)?.dates ?? []): Prescription[] => {
    const orphans = e.prescriptions.filter((p) => !p.date)
    return [...dates].sort().map((d, i) => e.prescriptions.find((p) => p.date === d) ?? { ...(orphans[i] ?? { sets: '', reps: '', load: '' }), date: d })
  }

  const touch = () => { setDirty(true); setMsg('') }
  const updBlock = (patch: Partial<Block>) => { setBlock({ ...block, ...patch }); touch() }
  const updSes = (sid: string, patch: Partial<BlockSession>) => { setSessions(sessions.map((s) => (s.id === sid ? { ...s, ...patch } : s))); touch() }
  const updEx = (eid: string, patch: Partial<BlockExercise>) => { setExercises(exercises.map((e) => (e.id === eid ? { ...e, ...patch } : e))); touch() }
  const updPresc = (e: BlockExercise, date: string, patch: Partial<Prescription>) =>
    updEx(e.id, { prescriptions: presc(e).map((p) => (p.date === date ? { ...p, ...patch } : p)) })
  const copyFirst = (e: BlockExercise) => {
    const p = presc(e); const f = p[0]
    updEx(e.id, { prescriptions: p.map((x) => ({ ...f, date: x.date })) })
  }
  const setDates = (sid: string, dates: string[]) => {
    // fissa le prescrizioni sulle date attuali prima di cambiarle, così non si spostano
    setExercises(exercises.map((e) => (e.block_session_id === sid ? { ...e, prescriptions: [...presc(e), ...e.prescriptions.filter((p) => p.date && !(sesOf(e)?.dates ?? []).includes(p.date))] } : e)))
    updSes(sid, { dates })
  }

  const sesExercises = exercises.filter((e) => e.block_session_id === activeSes).sort((a, b) => a.sort - b.sort)

  const addExercise = () => {
    const last = sesExercises[sesExercises.length - 1]
    setExercises([...exercises, {
      id: uid(), block_session_id: activeSes, section: last?.section ?? 'Parte centrale', sort: (last?.sort ?? -1) + 1,
      name: '', video_url: null, tut: null, intensity: null, rest: null, notes: null, has_load: true, load_type: 'kg', prescriptions: [],
    }]); touch()
  }
  const removeExercise = (e: BlockExercise) => {
    if (!confirm(`Eliminare "${e.name || 'esercizio'}"? Le registrazioni delle atlete su questo esercizio verranno cancellate.`)) return
    setExercises(exercises.filter((x) => x.id !== e.id)); setRemovedEx([...removedEx, e.id]); touch()
  }
  const move = (e: BlockExercise, dir: -1 | 1) => {
    const list = [...sesExercises]; const i = list.findIndex((x) => x.id === e.id); const j = i + dir
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    const sorts = new Map(list.map((x, k) => [x.id, k]))
    setExercises(exercises.map((x) => (sorts.has(x.id) ? { ...x, sort: sorts.get(x.id)! } : x))); touch()
  }
  const addSession = () => {
    const s: BlockSession = { id: uid(), block_id: block.id, label: 'Nuova seduta', weekday: 1, dates: [], warmup: null, notes: null, sort: sessions.length }
    setSessions([...sessions, s]); setActiveSes(s.id); touch()
  }
  const removeSession = (s: BlockSession) => {
    if (!confirm(`Eliminare la seduta "${s.label}" con tutti i suoi esercizi e le registrazioni?`)) return
    setSessions(sessions.filter((x) => x.id !== s.id)); setRemovedSes([...removedSes, s.id])
    setExercises(exercises.filter((x) => x.block_session_id !== s.id)); setActiveSes(sessions.find((x) => x.id !== s.id)?.id ?? ''); touch()
  }

  const save = async () => {
    setMsg('Salvataggio…')
    const errs: string[] = []
    const range = dateRange(sessions)
    const r1 = await supabase.from('blocks').update({ name: block.name, phase: block.phase, start_date: range?.[0] ?? block.start_date, weeks: Math.max(1, ...sessions.map((x) => x.dates.length)) }).eq('id', block.id)
    if (r1.error) errs.push(r1.error.message)
    if (removedEx.length) { const r = await supabase.from('block_exercises').delete().in('id', removedEx); if (r.error) errs.push(r.error.message) }
    if (removedSes.length) { const r = await supabase.from('block_sessions').delete().in('id', removedSes); if (r.error) errs.push(r.error.message) }
    if (sessions.length) { const r = await supabase.from('block_sessions').upsert(sessions); if (r.error) errs.push(r.error.message) }
    const ex = exercises.map((e) => ({ ...e, prescriptions: presc(e) }))
    if (ex.length) { const r = await supabase.from('block_exercises').upsert(ex); if (r.error) errs.push(r.error.message) }
    if (errs.length) { setMsg('Errore: ' + errs.join(' · ')); return }
    setRemovedEx([]); setRemovedSes([]); setDirty(false); setMsg('✓ Scheda salvata')
  }

  const deleteBlock = async () => {
    if (!confirm('Eliminare TUTTA la scheda e tutte le registrazioni collegate? Non si può annullare.')) return
    await supabase.from('blocks').delete().eq('id', block.id); nav('/schede')
  }

  const ses = sessions.find((s) => s.id === activeSes)
  const sections = Array.from(new Set(sesExercises.map((e) => e.section)))

  return (
    <div className="space-y-4">
      <Link to="/schede" className="text-sm text-sky-brand">‹ Schede</Link>

      <div className="card grid gap-3 md:grid-cols-3">
        <div className="md:col-span-2"><label className="label">Nome</label><input className="input font-semibold" value={block.name} onChange={(e) => updBlock({ name: e.target.value })} /></div>
        <div><label className="label">Fase</label><input className="input" value={block.phase ?? ''} onChange={(e) => updBlock({ phase: e.target.value || null })} /></div>
        <p className="md:col-span-3 text-xs text-slate-500">{(() => { const r = dateRange(sessions); return r ? `Sedute dal ${fmt(r[0])} al ${fmt(r[1])} · ${occurrences(sessions).length} in totale` : 'Nessuna data scelta: apri il calendario dentro ogni seduta.' })()}</p>
      </div>

      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
        {(['scheda', 'atlete', 'registro'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 rounded-lg text-sm font-semibold capitalize ${tab === t ? 'bg-white shadow text-navy-900' : 'text-slate-500'}`}>
            {t === 'atlete' ? 'A chi' : t}
          </button>
        ))}
      </div>

      {tab === 'scheda' && (
        <>
          <div className="flex gap-2 overflow-x-auto">
            {sessions.map((s) => (
              <button key={s.id} onClick={() => setActiveSes(s.id)}
                className={`shrink-0 px-3 py-2 rounded-xl text-sm font-semibold ${s.id === activeSes ? 'bg-navy-900 text-white' : 'bg-white ring-1 ring-slate-200 text-slate-600'}`}>{s.label}</button>
            ))}
            <button onClick={addSession} className="shrink-0 px-3 py-2 rounded-xl text-sm font-semibold text-sky-brand">+ seduta</button>
          </div>

          {ses && (
            <div className="card grid gap-3 md:grid-cols-3">
              <div className="md:col-span-2"><label className="label">Nome seduta</label><input className="input" value={ses.label} onChange={(e) => updSes(ses.id, { label: e.target.value })} /></div>
              <div className="flex items-end"><button className="text-sm text-slate-400 hover:text-rosa" onClick={() => removeSession(ses)}>Elimina seduta</button></div>
              <div className="md:col-span-3">
                <label className="label">Date in cui fare questa seduta ({ses.dates.length})</label>
                <div className="max-w-sm"><CalendarPicker value={ses.dates} onChange={(d) => setDates(ses.id, d)} marks={matchDays} /></div>
              </div>
              <div className="md:col-span-3"><label className="label">Riscaldamento (testo libero)</label>
                <textarea className="input min-h-16" value={ses.warmup ?? ''} onChange={(e) => updSes(ses.id, { warmup: e.target.value })} placeholder="es. Mobilità caviglia con power loop, mobilità toracica, extrarotatori spalla…" /></div>
              <div className="md:col-span-3"><label className="label">Note per le atlete (sostituzioni per ruolo, indicazioni…)</label>
                <textarea className="input min-h-16" value={ses.notes ?? ''} onChange={(e) => updSes(ses.id, { notes: e.target.value })} placeholder="es. LIBERI: al posto del 3… / PALLEGGIATRICI: al posto del 4…" /></div>
            </div>
          )}

          {sesExercises.map((e, idx) => {
            const pr = presc(e)
            const newSection = idx === 0 || sesExercises[idx - 1].section !== e.section
            return (
              <div key={e.id}>
                {newSection && <h3 className="text-xs font-bold uppercase tracking-wider text-rosa mt-2 mb-1.5">{e.section}</h3>}
                <div className="card space-y-3">
                  <div className="flex gap-2 items-start">
                    <span className="mt-2.5 w-6 h-6 shrink-0 rounded-full bg-navy-900 text-white text-xs grid place-items-center font-bold">{idx + 1}</span>
                    <input className="input font-semibold flex-1" placeholder="Esercizio (es. Back squat)" value={e.name} onChange={(ev) => updEx(e.id, { name: ev.target.value })} />
                    <div className="flex flex-col">
                      <button className="text-slate-400 px-1 leading-none" onClick={() => move(e, -1)}>▲</button>
                      <button className="text-slate-400 px-1 leading-none" onClick={() => move(e, 1)}>▼</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
                    <div><label className="label !text-xs">Fase</label>
                      <select className="input !py-1.5" value={SECTIONS.includes(e.section) ? e.section : '__'} onChange={(ev) => updEx(e.id, { section: ev.target.value === '__' ? e.section : ev.target.value })}>
                        {SECTIONS.map((s) => <option key={s}>{s}</option>)}{!SECTIONS.includes(e.section) && <option value="__">{e.section}</option>}
                      </select></div>
                    <div><label className="label !text-xs">Recupero</label><input className="input !py-1.5" placeholder="90''" value={e.rest ?? ''} onChange={(ev) => updEx(e.id, { rest: ev.target.value || null })} /></div>
                    <div><label className="label !text-xs">TUT</label><input className="input !py-1.5" placeholder="3-0-1" value={e.tut ?? ''} onChange={(ev) => updEx(e.id, { tut: ev.target.value || null })} /></div>
                    <div><label className="label !text-xs">Intensità</label><input className="input !py-1.5" placeholder="Buff +2" value={e.intensity ?? ''} onChange={(ev) => updEx(e.id, { intensity: ev.target.value || null })} /></div>
                    <div><label className="label !text-xs">L'atleta registra</label>
                      <select className="input !py-1.5" value={!e.has_load ? 'fatto' : e.load_type === 'elastico' ? 'elastico' : 'kg'}
                        onChange={(ev) => updEx(e.id, ev.target.value === 'fatto' ? { has_load: false } : { has_load: true, load_type: ev.target.value as 'kg' | 'elastico' })}>
                        <option value="kg">Peso per serie (kg)</option><option value="elastico">Elastico per serie (colore)</option><option value="fatto">Solo "fatto"</option>
                      </select></div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="text-sm">
                      <thead><tr className="text-xs text-slate-500">
                        <th className="pr-2 text-left font-medium">Data</th>
                        {pr.map((p) => <th key={p.date} className="px-1 font-medium">{fmt(p.date)}</th>)}
                      </tr></thead>
                      <tbody>
                        {([['sets', 'Serie'], ['reps', 'Rip.'], ['load', 'Carico']] as const).map(([k, lab]) => (
                          <tr key={k}>
                            <td className="pr-2 text-xs text-slate-500">{lab}</td>
                            {pr.map((p) => (
                              <td key={p.date} className="px-0.5 py-0.5">
                                <input className="input !w-20 !px-2 !py-1 text-center" value={p[k]} placeholder={k === 'load' ? 'kg / note' : ''}
                                  onChange={(ev) => updPresc(e, p.date, { [k]: ev.target.value })} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!pr.length && <p className="text-xs text-amber-600">Scegli prima le date della seduta: per ogni data potrai indicare serie, ripetizioni e carico.</p>}
                    {pr.length > 1 && <button className="text-xs text-sky-brand mt-1" onClick={() => copyFirst(e)}>Copia la prima data su tutte</button>}
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    <input className="input !py-1.5 text-sm" placeholder="Note di esecuzione" value={e.notes ?? ''} onChange={(ev) => updEx(e.id, { notes: ev.target.value || null })} />
                    <input className="input !py-1.5 text-sm" placeholder="Link video (facoltativo)" value={e.video_url ?? ''} onChange={(ev) => updEx(e.id, { video_url: ev.target.value || null })} />
                  </div>
                  <div className="text-right"><button className="text-xs text-slate-400 hover:text-rosa" onClick={() => removeExercise(e)}>Elimina esercizio</button></div>
                </div>
              </div>
            )
          })}
          {ses && <button onClick={addExercise} className="btn-ghost w-full">+ Aggiungi esercizio</button>}
          {!sections.length && ses && <p className="text-sm text-slate-400 text-center">Nessun esercizio in questa seduta.</p>}

          <div className="sticky bottom-20 md:bottom-4 z-10">
            <div className={`card flex items-center gap-3 shadow-lg ${dirty ? 'ring-2 ring-rosa' : ''}`}>
              <span className="flex-1 text-sm text-slate-600">{msg || (dirty ? 'Modifiche non salvate' : 'Tutto salvato')}</span>
              <button className="btn-accent" onClick={save} disabled={!dirty}>Salva scheda</button>
            </div>
          </div>
          <div className="text-center"><button onClick={deleteBlock} className="text-xs text-slate-400 hover:text-rosa">Elimina l'intera scheda</button></div>
        </>
      )}

      {tab === 'atlete' && <Assign blockId={block.id} />}
      {tab === 'registro' && <Register block={block} sessions={sessions} exercises={exercises} />}
    </div>
  )
}

function Assign({ blockId }: { blockId: string }) {
  const { athletes } = useAthletes()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [msg, setMsg] = useState('')
  useEffect(() => {
    supabase.from('block_assignments').select('athlete_id').eq('block_id', blockId)
      .then(({ data }) => setSel(new Set((data ?? []).map((r) => r.athlete_id))))
  }, [blockId])
  // salvataggio immediato a ogni tocco
  const apply = async (next: Set<string>) => {
    const added = [...next].filter((x) => !sel.has(x)), removed = [...sel].filter((x) => !next.has(x))
    setSel(next); setMsg('Salvataggio…')
    if (removed.length) { const { error } = await supabase.from('block_assignments').delete().eq('block_id', blockId).in('athlete_id', removed); if (error) { setMsg('Errore: ' + error.message); return } }
    if (added.length) { const { error } = await supabase.from('block_assignments').insert(added.map((a) => ({ block_id: blockId, athlete_id: a }))); if (error) { setMsg('Errore: ' + error.message); return } }
    setMsg(`✓ Salvato · assegnata a ${next.size} atlete`)
  }
  const toggle = (id: string) => { const s = new Set(sel); if (s.has(id)) s.delete(id); else s.add(id); apply(s) }
  const byPos = athletes.reduce<Record<string, typeof athletes>>((acc, a) => { const k = a.position ?? 'senza ruolo'; (acc[k] ??= []).push(a); return acc }, {})
  return (
    <div className="card space-y-4">
      <div className="flex gap-2">
        <button className="btn-ghost !py-1.5 text-sm" onClick={() => apply(new Set(athletes.map((a) => a.id)))}>Seleziona tutte</button>
        <button className="btn-ghost !py-1.5 text-sm" onClick={() => apply(new Set())}>Nessuna</button>
      </div>
      {Object.entries(byPos).map(([pos, list]) => (
        <div key={pos}>
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">{pos}</h3>
            <button className="text-xs text-sky-brand" onClick={() => apply(new Set([...sel, ...list.map((a) => a.id)]))}>+ tutte</button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {list.map((a) => (
              <label key={a.id} className={`flex items-center gap-2 p-2 rounded-xl ring-1 cursor-pointer ${sel.has(a.id) ? 'ring-rosa bg-rosa-soft' : 'ring-slate-200'}`}>
                <input type="checkbox" className="accent-rosa w-4 h-4" checked={sel.has(a.id)} onChange={() => toggle(a.id)} />
                <span className="text-sm font-medium">{displayName(a)}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
      <p className="text-sm text-emerald-600 h-5">{msg || 'Le modifiche si salvano da sole.'}</p>
    </div>
  )
}

function Register({ block, sessions, exercises }: { block: Block; sessions: BlockSession[]; exercises: BlockExercise[] }) {
  const { athletes } = useAthletes()
  const occ = useMemo(() => occurrences(sessions), [sessions])
  const [key, setKey] = useState(() => { const o = defaultOccurrence(occ, today()); return o ? `${o.session.id}|${o.date}` : '' })
  const [sesId, date] = key.split('|')
  const [logs, setLogs] = useState<ExerciseLog[]>([])
  const [assigned, setAssigned] = useState<Set<string>>(new Set())
  const ex = useMemo(() => exercises.filter((e) => e.block_session_id === sesId).sort((a, b) => a.sort - b.sort), [exercises, sesId])

  useEffect(() => {
    supabase.from('block_assignments').select('athlete_id').eq('block_id', block.id).then(({ data }) => setAssigned(new Set((data ?? []).map((r) => r.athlete_id))))
  }, [block.id])
  useEffect(() => {
    if (!ex.length || !date) { setLogs([]); return }
    supabase.from('exercise_logs').select('*').eq('session_date', date).in('block_exercise_id', ex.map((e) => e.id))
      .then(({ data }) => setLogs((data ?? []) as ExerciseLog[]))
  }, [ex, date])

  const list = athletes.filter((a) => assigned.has(a.id))
  const mods = logs.filter((l) => l.modified)
  if (!occ.length) return <div className="card text-slate-500 text-sm">Nessuna data scelta per questa scheda.</div>

  return (
    <div className="space-y-4">
      <div className="card">
        <label className="label">Seduta</label>
        <select className="input" value={key} onChange={(e) => setKey(e.target.value)}>
          {occ.map((o) => <option key={o.session.id + o.date} value={`${o.session.id}|${o.date}`}>{fmt(o.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {o.session.label}</option>)}
        </select>
      </div>

      {mods.length > 0 && (
        <div className="card bg-rosa-soft/50 ring-rosa/30 space-y-1">
          <h3 className="font-semibold text-rosa">Modifiche delle atlete</h3>
          {mods.map((m) => {
            const a = athletes.find((x) => x.id === m.athlete_id); const e = ex.find((x) => x.id === m.block_exercise_id)
            return <div key={m.athlete_id + m.block_exercise_id} className="text-sm"><b>{a ? displayName(a) : '?'}</b> · {e?.name}: {m.sets ?? '?'}×{m.reps ?? '?'} {m.reason && <span className="text-slate-600">— “{m.reason}”</span>}</div>
          })}
        </div>
      )}

      <div className="card !p-0 overflow-x-auto">
        <table className="text-sm w-full">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr><th className="text-left p-2 sticky left-0 bg-slate-50">Atleta</th>{ex.map((e, i) => <th key={e.id} className="p-2 font-medium min-w-20">{i + 1}. {e.name}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((a) => (
              <tr key={a.id}>
                <td className="p-2 font-medium sticky left-0 bg-white"><Link className="text-navy-900" to={`/atlete/${a.id}/scheda/${block.id}?d=${date}&s=${sesId}`}>{displayName(a)}</Link></td>
                {ex.map((e) => {
                  const l = logs.find((x) => x.athlete_id === a.id && x.block_exercise_id === e.id)
                  return (
                    <td key={e.id} className={`p-2 text-center ${l?.modified ? 'bg-rosa-soft text-rosa font-semibold' : ''}`} title={l?.reason ?? ''}>
                      {l ? (l.set_data?.some((x) => x.kg !== null || x.band) ? <span className="text-xs">{l.set_data.map((x) => (x.band ? x.band : x.kg ?? '–')).join(' · ')}{l.set_data.some((x) => x.kg !== null) ? ' kg' : ''}</span> : l.load_kg !== null ? `${l.load_kg} kg` : '✓') : <span className="text-slate-300">–</span>}
                      {l?.modified && <div className="text-[10px]">{l.sets}×{l.reps}</div>}
                    </td>
                  )
                })}
              </tr>
            ))}
            {!list.length && <tr><td className="p-6 text-center text-slate-400" colSpan={ex.length + 1}>Nessuna atleta assegnata (scheda "A chi").</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">Clicca su un'atleta per vedere o compilare la sua scheda. In rosa le righe modificate dall'atleta.</p>
    </div>
  )
}
