import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fmt, fmtLong, today } from '../lib/dates'
import { dateRange, defaultOccurrence, occurrences } from '../lib/blocks'
import type { Block, BlockExercise, BlockSession, ExerciseLog, SetEntry } from '../lib/types'

const BANDS = ['giallo', 'rosso', 'verde', 'blu', 'nero', 'viola', 'grigio', 'arancione']
/** numero di serie dalla prescrizione: "3" → 3, "3-4" → 4 */
const setsFrom = (s?: string | null) => { const n = Math.max(0, ...((s ?? '').match(/\d+/g) ?? []).map(Number)); return Math.min(n || 1, 12) }

interface Props {
  athleteId: string
  isAdmin?: boolean
  blockId?: string
  initialDate?: string
  initialSession?: string
}

type Draft = Pick<ExerciseLog, 'load_kg' | 'set_data' | 'modified' | 'sets' | 'reps' | 'reason' | 'substitute_name' | 'notes'> & { touched?: boolean }

export default function WorkoutView({ athleteId, isAdmin = false, blockId, initialDate, initialSession }: Props) {
  const [blocks, setBlocks] = useState<Block[]>([])
  const [block, setBlock] = useState<Block | null>(null)
  const [sessions, setSessions] = useState<BlockSession[]>([])
  const [exercises, setExercises] = useState<BlockExercise[]>([])
  const [key, setKey] = useState('')
  const [ranges, setRanges] = useState<Record<string, [string, string] | null>>({})
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [status, setStatus] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [showPast, setShowPast] = useState(false)
  const t = today()

  // schede assegnate
  useEffect(() => {
    (async () => {
      const { data: as } = await supabase.from('block_assignments').select('block_id').eq('athlete_id', athleteId)
      const ids = (as ?? []).map((r) => r.block_id)
      if (!ids.length) { setBlocks([]); setLoaded(true); return }
      const { data } = await supabase.from('blocks').select('*').in('id', ids).order('start_date', { ascending: false })
      const bs = (data ?? []) as Block[]
      const { data: ss } = await supabase.from('block_sessions').select('*').in('block_id', ids)
      const r: Record<string, [string, string] | null> = {}
      for (const b of bs) r[b.id] = dateRange(((ss ?? []) as BlockSession[]).filter((x) => x.block_id === b.id))
      setRanges(r)
      bs.sort((a, b) => (r[b.id]?.[0] ?? '').localeCompare(r[a.id]?.[0] ?? ''))
      setBlocks(bs)
      const pick = bs.find((b) => b.id === blockId) ?? bs.find((b) => r[b.id] && r[b.id]![0] <= t && t <= r[b.id]![1]) ?? [...bs].reverse().find((b) => r[b.id] && r[b.id]![0] > t) ?? bs[0]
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
      const occ = occurrences(s)
      const init = occ.find((o) => o.session.id === initialSession && o.date === initialDate) ?? defaultOccurrence(occ, t)
      setKey(init ? `${init.session.id}|${init.date}` : '')
      if (s.length) {
        const { data: ex } = await supabase.from('block_exercises').select('*').in('block_session_id', s.map((x) => x.id)).order('sort')
        setExercises((ex ?? []) as BlockExercise[])
      } else setExercises([])
    })()
  }, [block, t, initialDate, initialSession])

  const occ = useMemo(() => occurrences(sessions), [sessions])
  const [sesId, date] = key ? key.split('|') : ['', '']
  const pos = occ.findIndex((o) => o.session.id === sesId && o.date === date)
  const go = (i: number) => { const o = occ[i]; if (o) setKey(`${o.session.id}|${o.date}`) }
  const ex = useMemo(() => exercises.filter((e) => e.block_session_id === sesId).sort((a, b) => a.sort - b.sort), [exercises, sesId])

  // registrazioni esistenti
  useEffect(() => {
    setStatus('')
    if (!ex.length) { setDrafts({}); return }
    if (!date) { setDrafts({}); return }
    supabase.from('exercise_logs').select('*').eq('athlete_id', athleteId).eq('session_date', date).in('block_exercise_id', ex.map((e) => e.id))
      .then(({ data }) => {
        const d: Record<string, Draft> = {}
        for (const l of (data ?? []) as ExerciseLog[]) d[l.block_exercise_id] = { ...l }
        setDrafts(d)
      })
  }, [ex, date, athleteId])

  if (!loaded) return null
  if (!block) return (
    <div className="card text-center text-slate-500 py-10">
      <div className="text-4xl mb-2">📋</div>Nessuna scheda assegnata per ora.
    </div>
  )

  const ses = sessions.find((s) => s.id === sesId)
  const range = ranges[block.id]
  const get = (id: string): Draft => drafts[id] ?? { load_kg: null, set_data: null, modified: false, sets: null, reps: null, reason: null, substitute_name: null, notes: null }
  const upd = (id: string, patch: Partial<Draft>) => { setDrafts({ ...drafts, [id]: { ...get(id), ...patch, touched: true } }); setStatus('') }

  const save = async () => {
    const rows = ex.filter((e) => drafts[e.id]?.touched).map((e) => {
      const d = get(e.id)
      return {
        athlete_id: athleteId, block_exercise_id: e.id, session_date: date,
        load_kg: d.set_data?.some((x) => x.kg !== null) ? Math.max(...d.set_data.filter((x) => x.kg !== null).map((x) => x.kg!)) : d.load_kg,
        set_data: d.set_data, modified: d.modified,
        sets: d.modified ? d.sets : null, reps: d.modified ? d.reps : null, reason: d.modified ? d.reason : null,
        substitute_name: d.substitute_name, notes: d.notes,
      }
    })
    if (!rows.length) { setStatus('Niente di nuovo da salvare'); return }
    setStatus('Salvataggio…')
    const { error } = await supabase.from('exercise_logs').upsert(rows, { onConflict: 'athlete_id,block_exercise_id,session_date' })
    if (error) { setStatus('Errore: ' + error.message); return }
    setDrafts(Object.fromEntries(Object.entries(drafts).map(([k, v]) => [k, { ...v, touched: false }])))
    setStatus('✓ Salvato')
  }

  const dirty = Object.values(drafts).some((d) => d.touched)

  const isPast = (b: Block) => !!ranges[b.id] && ranges[b.id]![1] < t
  const current = blocks.filter((b) => !isPast(b))
  const past = blocks.filter(isPast)
  const label = (b: Block) => { const r = ranges[b.id]; return r ? (r[0] === r[1] ? fmt(r[0]) : `${fmt(r[0])} – ${fmt(r[1])}`) : 'date da fissare' }

  return (
    <div className="space-y-4">
      {(current.length > 1 || past.length > 0) && (
        <div className="space-y-2">
          {current.length > 0 && <div className="text-xs font-bold uppercase tracking-wider text-slate-500">In corso</div>}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {current.map((b) => (
              <button key={b.id} onClick={() => setBlock(b)} className={`shrink-0 text-left rounded-xl px-3 py-2 ${b.id === block.id ? 'bg-navy-900 text-white' : 'bg-white ring-1 ring-slate-200'}`}>
                <div className="font-semibold text-sm">{b.name}</div><div className="text-[11px] opacity-70">{label(b)}</div>
              </button>
            ))}
          </div>
          {past.length > 0 && (
            <div>
              <button className="text-sm text-sky-brand" onClick={() => setShowPast(!showPast)}>{showPast ? '▾' : '▸'} Schede precedenti ({past.length})</button>
              {showPast && (
                <div className="flex gap-2 overflow-x-auto pb-1 mt-2">
                  {past.map((b) => (
                    <button key={b.id} onClick={() => setBlock(b)} className={`shrink-0 text-left rounded-xl px-3 py-2 ${b.id === block.id ? 'bg-slate-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      <div className="font-semibold text-sm">{b.name}</div><div className="text-[11px] opacity-70">{label(b)}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <div className="rounded-2xl bg-gradient-to-br from-navy-950 to-navy-800 text-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs uppercase tracking-wider text-sky-200/80">{block.phase ?? 'Scheda'}</div>
            <div className="font-bold text-lg">{block.name}{isPast(block) && <span className="ml-2 chip bg-white/15 text-white/80">conclusa</span>}</div>
            {range && <div className="text-xs text-white/60">{range[0] === range[1] ? fmt(range[0]) : `${fmt(range[0])} – ${fmt(range[1])}`}</div>}
          </div>
          <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1">
            <button className="px-2 py-1 disabled:opacity-30" disabled={pos <= 0} onClick={() => go(pos - 1)}>‹</button>
            <span className="text-sm font-semibold w-12 text-center">{pos + 1}/{occ.length}</span>
            <button className="px-2 py-1 disabled:opacity-30" disabled={pos >= occ.length - 1} onClick={() => go(pos + 1)}>›</button>
          </div>
        </div>
        <div className="flex gap-1.5 mt-3 overflow-x-auto pb-1">
          {occ.map((o, i) => (
            <button key={o.session.id + o.date} onClick={() => go(i)}
              className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-center leading-tight ${i === pos ? 'bg-rosa text-white' : o.date === t ? 'bg-white/25 text-white' : 'bg-white/10 text-white/70'}`}>
              <div>{fmt(o.date, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
              <div className="font-normal opacity-80">{o.session.label.split(' ')[0]}</div>
            </button>
          ))}
        </div>
        {ses && date && <div className="mt-2 text-sm text-white/80"><span className="font-semibold text-white">{ses.label}</span> · <span className="capitalize">{fmtLong(date)}</span>{date === t && <span className="ml-2 chip bg-rosa text-white">oggi</span>}</div>}
        {!occ.length && <div className="mt-2 text-sm text-white/70">Le date di questa scheda non sono ancora state fissate.</div>}
      </div>

      {ses?.warmup && <div className="card text-sm"><span className="font-semibold text-navy-900">Riscaldamento · </span><span className="text-slate-600 whitespace-pre-line">{ses.warmup}</span></div>}
      {ses?.notes && <div className="card text-sm bg-sky-soft/60 ring-sky-brand/20 whitespace-pre-line text-navy-900">{ses.notes}</div>}

      {ex.map((e, i) => {
        const p = e.prescriptions.find((x) => x.date === date)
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
                {e.has_load && <span className="text-xs text-slate-400">{e.load_type === 'elastico' ? 'Scrivi il colore dell\'elastico per ogni serie' : 'Scrivi il peso di ogni serie'}</span>}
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

              {e.has_load && (() => {
                const n = d.modified && d.sets ? Math.min(d.sets, 12) : setsFrom(p?.sets)
                const rows: SetEntry[] = Array.from({ length: n }, (_, k) => d.set_data?.[k] ?? { kg: k === 0 && d.load_kg !== null && !d.set_data ? d.load_kg : null, band: null })
                const setRow = (k: number, patch: Partial<SetEntry>) => upd(e.id, { set_data: rows.map((r, j) => (j === k ? { ...r, ...patch } : r)) })
                const elastic = e.load_type === 'elastico'
                return (
                  <div className="space-y-1.5">
                    {rows.map((r, k) => (
                      <div key={k} className="flex items-center gap-2">
                        <span className="w-16 text-xs font-semibold text-slate-500">Serie {k + 1}</span>
                        {elastic ? (
                          <>
                            <input className="input !py-1.5 !w-36" list="odv-bands" placeholder={k > 0 && rows[k - 1].band ? rows[k - 1].band! : 'colore'} value={r.band ?? ''} onChange={(ev) => setRow(k, { band: ev.target.value || null })} />
                          </>
                        ) : (
                          <>
                            <input className="input !py-1.5 !w-24 text-center font-semibold" type="number" inputMode="decimal" step="0.5"
                              placeholder={k > 0 && rows[k - 1].kg !== null ? String(rows[k - 1].kg) : 'kg'} value={r.kg ?? ''} onChange={(ev) => setRow(k, { kg: ev.target.value === '' ? null : +ev.target.value })} />
                            <span className="text-sm text-slate-500">kg</span>
                          </>
                        )}
                        {k > 0 && (elastic ? !r.band && rows[k - 1].band : r.kg === null && rows[k - 1].kg !== null) && (
                          <button type="button" className="text-xs text-sky-brand" onClick={() => setRow(k, elastic ? { band: rows[k - 1].band } : { kg: rows[k - 1].kg })}>= come prima</button>
                        )}
                      </div>
                    ))}
                    {!elastic && <p className="text-[11px] text-slate-400">Peso <b>totale</b>: se usi il bilanciere conta anche i suoi 20 kg (es. bilanciere + 2 dischi da 10 = 40 kg).</p>}
                  </div>
                )
              })()}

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
      <datalist id="odv-bands">{BANDS.map((b) => <option key={b} value={b} />)}</datalist>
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
