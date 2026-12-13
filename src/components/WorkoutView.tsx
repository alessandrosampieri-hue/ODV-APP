import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fmt, fmtLong, today, weekday } from '../lib/dates'
import { blockEnd, blockWeek, sessionDate } from '../lib/blocks'
import type { Block, BlockExercise, BlockSession, ExerciseLog } from '../lib/types'

interface Props {
  athleteId: string
  isAdmin?: boolean
  blockId?: string
  initialWeek?: number
  initialSession?: string
}

type Draft = Pick<ExerciseLog, 'load_kg' | 'modified' | 'sets' | 'reps' | 'reason' | 'substitute_name' | 'notes'> & { touched?: boolean }

export default function WorkoutView({ athleteId, isAdmin = false, blockId, initialWeek, initialSession }: Props) {
  const [blocks, setBlocks] = useState<Block[]>([])
  const [block, setBlock] = useState<Block | null>(null)
  const [sessions, setSessions] = useState<BlockSession[]>([])
  const [exercises, setExercises] = useState<BlockExercise[]>([])
  const [week, setWeek] = useState(1)
  const [sesId, setSesId] = useState('')
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [status, setStatus] = useState('')
  const [loaded, setLoaded] = useState(false)
  const t = today()

  // schede assegnate
  useEffect(() => {
    (async () => {
      const { data: as } = await supabase.from('block_assignments').select('block_id').eq('athlete_id', athleteId)
      const ids = (as ?? []).map((r) => r.block_id)
      if (!ids.length) { setBlocks([]); setLoaded(true); return }
      const { data } = await supabase.from('blocks').select('*').in('id', ids).order('start_date', { ascending: false })
      const bs = (data ?? []) as Block[]
      setBlocks(bs)
      const pick = bs.find((b) => b.id === blockId) ?? bs.find((b) => b.start_date <= t && t <= blockEnd(b)) ?? bs.find((b) => b.start_date > t) ?? bs[0]
      setBlock(pick ?? null)
      setLoaded(true)
    })()
  }, [athleteId, blockId, t])

  // sedute + esercizi della scheda
  useEffect(() => {
    if (!block) return
    (async () => {
      const { data: ss } = await supabase.from('block_sessions').select('*').eq('block_id', block.id).order('sort')
      const s = (ss ?? []) as BlockSession[]
      setSessions(s)
      const w = initialWeek ?? blockWeek(block, t) ?? (t < block.start_date ? 1 : block.weeks)
      setWeek(w)
      const todays = s.find((x) => x.weekday === weekday(t))
      setSesId(initialSession && s.some((x) => x.id === initialSession) ? initialSession : todays?.id ?? s[0]?.id ?? '')
      if (s.length) {
        const { data: ex } = await supabase.from('block_exercises').select('*').in('block_session_id', s.map((x) => x.id)).order('sort')
        setExercises((ex ?? []) as BlockExercise[])
      } else setExercises([])
    })()
  }, [block, t, initialWeek, initialSession])

  const ex = useMemo(() => exercises.filter((e) => e.block_session_id === sesId).sort((a, b) => a.sort - b.sort), [exercises, sesId])

  // registrazioni esistenti
  useEffect(() => {
    setStatus('')
    if (!ex.length) { setDrafts({}); return }
    supabase.from('exercise_logs').select('*').eq('athlete_id', athleteId).eq('week', week).in('block_exercise_id', ex.map((e) => e.id))
      .then(({ data }) => {
        const d: Record<string, Draft> = {}
        for (const l of (data ?? []) as ExerciseLog[]) d[l.block_exercise_id] = { ...l }
        setDrafts(d)
      })
  }, [ex, week, athleteId])

  if (!loaded) return null
  if (!block) return (
    <div className="card text-center text-slate-500 py-10">
      <div className="text-4xl mb-2">📋</div>Nessuna scheda assegnata per ora.
    </div>
  )

  const ses = sessions.find((s) => s.id === sesId)
  const date = ses ? sessionDate(block, ses, week) : null
  const get = (id: string): Draft => drafts[id] ?? { load_kg: null, modified: false, sets: null, reps: null, reason: null, substitute_name: null, notes: null }
  const upd = (id: string, patch: Partial<Draft>) => { setDrafts({ ...drafts, [id]: { ...get(id), ...patch, touched: true } }); setStatus('') }

  const save = async () => {
    const rows = ex.filter((e) => drafts[e.id]?.touched).map((e) => {
      const d = get(e.id)
      return {
        athlete_id: athleteId, block_exercise_id: e.id, week,
        load_kg: d.load_kg, modified: d.modified,
        sets: d.modified ? d.sets : null, reps: d.modified ? d.reps : null, reason: d.modified ? d.reason : null,
        substitute_name: d.substitute_name, notes: d.notes,
      }
    })
    if (!rows.length) { setStatus('Niente di nuovo da salvare'); return }
    setStatus('Salvataggio…')
    const { error } = await supabase.from('exercise_logs').upsert(rows, { onConflict: 'athlete_id,block_exercise_id,week' })
    if (error) { setStatus('Errore: ' + error.message); return }
    setDrafts(Object.fromEntries(Object.entries(drafts).map(([k, v]) => [k, { ...v, touched: false }])))
    setStatus('✓ Salvato')
  }

  const dirty = Object.values(drafts).some((d) => d.touched)

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-navy-950 to-navy-800 text-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs uppercase tracking-wider text-sky-200/80">{block.phase ?? 'Scheda'}</div>
            {blocks.length > 1 ? (
              <select className="bg-transparent font-bold text-lg -ml-1 outline-none" value={block.id} onChange={(e) => setBlock(blocks.find((b) => b.id === e.target.value) ?? null)}>
                {blocks.map((b) => <option key={b.id} value={b.id} className="text-slate-900">{b.name}</option>)}
              </select>
            ) : <div className="font-bold text-lg">{block.name}</div>}
            <div className="text-xs text-white/60">{fmt(block.start_date)} – {fmt(blockEnd(block))}</div>
          </div>
          <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1">
            <button className="px-2 py-1 disabled:opacity-30" disabled={week <= 1} onClick={() => setWeek(week - 1)}>‹</button>
            <span className="text-sm font-semibold w-14 text-center">Sett. {week}</span>
            <button className="px-2 py-1 disabled:opacity-30" disabled={week >= block.weeks} onClick={() => setWeek(week + 1)}>›</button>
          </div>
        </div>
        <div className="flex gap-2 mt-3 overflow-x-auto">
          {sessions.map((s) => (
            <button key={s.id} onClick={() => setSesId(s.id)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-sm font-semibold ${s.id === sesId ? 'bg-rosa text-white' : 'bg-white/10 text-white/80'}`}>{s.label}</button>
          ))}
        </div>
        {date && <div className="mt-2 text-sm text-white/80 capitalize">{fmtLong(date)}{date === t && <span className="ml-2 chip bg-rosa text-white">oggi</span>}</div>}
      </div>

      {ses?.warmup && <div className="card text-sm"><span className="font-semibold text-navy-900">Riscaldamento · </span><span className="text-slate-600 whitespace-pre-line">{ses.warmup}</span></div>}
      {ses?.notes && <div className="card text-sm bg-sky-soft/60 ring-sky-brand/20 whitespace-pre-line text-navy-900">{ses.notes}</div>}

      {ex.map((e, i) => {
        const p = e.prescriptions.find((x) => x.week === week)
        const d = get(e.id)
        const newSection = i === 0 || ex[i - 1].section !== e.section
        return (
          <div key={e.id}>
            {newSection && <h3 className="text-xs font-bold uppercase tracking-wider text-rosa mt-1 mb-1.5">{e.section}</h3>}
            <div className={`card space-y-3 ${d.modified ? 'ring-2 ring-rosa/40' : ''}`}>
              <div className="flex gap-3">
                <span className="w-7 h-7 shrink-0 rounded-full bg-navy-900 text-white text-xs grid place-items-center font-bold">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-navy-900 leading-tight">
                    {d.substitute_name ? <><s className="text-slate-400 font-normal">{e.name}</s> {d.substitute_name}</> : e.name}
                    {e.video_url && <a href={e.video_url} target="_blank" rel="noreferrer" className="ml-2 chip bg-rosa-soft text-rosa">▶ video</a>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {p && (p.sets || p.reps) && <span className="chip bg-navy-900 text-white text-sm !px-3">{p.sets}{p.sets && p.reps && ' × '}{p.reps}</span>}
                    {p?.load && <span className="chip bg-sky-soft text-sky-brand">{p.load}</span>}
                    {e.rest && <span className="chip bg-slate-100 text-slate-600">rec {e.rest}</span>}
                    {e.tut && <span className="chip bg-slate-100 text-slate-600">TUT {e.tut}</span>}
                    {e.intensity && <span className="chip bg-slate-100 text-slate-600">{e.intensity}</span>}
                  </div>
                  {e.notes && <p className="text-xs text-slate-500 mt-1.5">{e.notes}</p>}
                </div>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                {e.has_load && (
                  <div className="flex items-center gap-1.5">
                    <input className="input !w-24 text-center font-semibold" type="number" inputMode="decimal" step="0.5" placeholder="peso"
                      value={d.load_kg ?? ''} onChange={(ev) => upd(e.id, { load_kg: ev.target.value === '' ? null : +ev.target.value })} />
                    <span className="text-sm text-slate-500">kg</span>
                  </div>
                )}
                {!e.has_load && (
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input type="checkbox" className="accent-navy-900 w-5 h-5" checked={!!drafts[e.id]} onChange={() => upd(e.id, {})} /> Fatto
                  </label>
                )}
                <label className="flex items-center gap-2 text-sm text-slate-600 ml-auto">
                  <input type="checkbox" className="accent-rosa w-5 h-5" checked={d.modified}
                    onChange={(ev) => upd(e.id, { modified: ev.target.checked, sets: d.sets ?? (p?.sets ? +p.sets || null : null), reps: d.reps ?? p?.reps ?? null })} />
                  Ho modificato
                </label>
              </div>

              {d.modified && (
                <div className="grid grid-cols-4 gap-2 bg-rosa-soft/50 p-2 rounded-xl">
                  <div><label className="label !text-xs">Serie</label><input className="input !py-1.5 text-center" type="number" inputMode="numeric" value={d.sets ?? ''} onChange={(ev) => upd(e.id, { sets: ev.target.value === '' ? null : +ev.target.value })} /></div>
                  <div><label className="label !text-xs">Rip.</label><input className="input !py-1.5 text-center" value={d.reps ?? ''} onChange={(ev) => upd(e.id, { reps: ev.target.value || null })} /></div>
                  <div className="col-span-2"><label className="label !text-xs">Motivo</label><input className="input !py-1.5" placeholder="es. dolore spalla" value={d.reason ?? ''} onChange={(ev) => upd(e.id, { reason: ev.target.value || null })} /></div>
                </div>
              )}
              {isAdmin && (
                <input className="input !py-1.5 text-sm" placeholder="Sostituisci esercizio (solo admin)" value={d.substitute_name ?? ''}
                  onChange={(ev) => upd(e.id, { substitute_name: ev.target.value || null })} />
              )}
            </div>
          </div>
        )
      })}
      {!ex.length && <p className="text-center text-slate-400 text-sm">Nessun esercizio in questa seduta.</p>}

      {ex.length > 0 && (
        <div className="sticky bottom-20 md:bottom-4 z-10">
          <div className={`card flex items-center gap-3 shadow-lg ${dirty ? 'ring-2 ring-rosa' : ''}`}>
            <span className="flex-1 text-sm text-slate-600">{status || (dirty ? 'Modifiche da salvare' : 'Ricorda anche l\'RPE nella pagina Oggi')}</span>
            <button className="btn-accent" onClick={save} disabled={!dirty}>Salva</button>
          </div>
        </div>
      )}
    </div>
  )
}
