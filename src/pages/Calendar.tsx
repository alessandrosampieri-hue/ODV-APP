import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useRole } from '../lib/auth'
import { addDays, fmt, fromISO, toISO, today, weekday } from '../lib/dates'
import type { LineupRow, Match, SessionLog, TrainingOverride, TrainingSlot } from '../lib/types'
import { displayName, useAthletes } from '../lib/useAthletes'
import { parseMatchesSheet, type ParsedMatch } from '../lib/matchImport'

const GIORNI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica']
const hm = (t?: string | null) => (t ? t.slice(0, 5) : '')

type Ev =
  | { kind: 'training'; date: string; time: string; venue: string; note: string | null; cancelled: boolean; slot: TrainingSlot | null; override: TrainingOverride | null }
  | { kind: 'match'; date: string; time: string; match: Match }

export default function Calendar() {
  const { canEdit, canViewAll } = useRole()
  const [tab, setTab] = useState<'cal' | 'stats'>('cal')
  const [month, setMonth] = useState(() => today().slice(0, 7))
  const [slots, setSlots] = useState<TrainingSlot[]>([])
  const [ovr, setOvr] = useState<TrainingOverride[]>([])
  const [matches, setMatches] = useState<Match[]>([])
  const [edit, setEdit] = useState<Ev | null>(null)
  const [panel, setPanel] = useState<'' | 'slots' | 'match' | 'import'>('')
  const [view, setView] = useState<'train' | 'match'>('train')
  const [err, setErr] = useState('')

  const load = async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('training_slots').select('*').order('weekday'),
      supabase.from('training_overrides').select('*'),
      supabase.from('matches').select('*').order('date'),
    ])
    setErr(a.error ? 'Calendario allenamenti non disponibile: manca l\'aggiornamento 006 del database.' : '')
    setSlots((a.data ?? []) as TrainingSlot[]); setOvr((b.data ?? []) as TrainingOverride[]); setMatches((c.data ?? []) as Match[])
  }
  useEffect(() => { load() }, [])

  const days = useMemo(() => {
    const first = `${month}-01`
    const out: { date: string; events: Ev[] }[] = []
    for (let d = first; d.slice(0, 7) === month; d = addDays(d, 1)) {
      const evs: Ev[] = []
      if (view === 'train') for (const s of slots.filter((x) => x.active && x.weekday === weekday(d))) {
        const o = ovr.find((x) => x.date === d && x.slot_id === s.id) ?? null
        evs.push({ kind: 'training', date: d, time: hm(o?.time ?? s.time), venue: o?.venue ?? s.venue, note: o?.note ?? null, cancelled: !!o?.cancelled, slot: s, override: o })
      }
      if (view === 'train') for (const o of ovr.filter((x) => x.date === d && !x.slot_id))
        evs.push({ kind: 'training', date: d, time: hm(o.time), venue: o.venue ?? '', note: o.note, cancelled: o.cancelled, slot: null, override: o })
      if (view === 'match') for (const m of matches.filter((x) => x.date === d)) evs.push({ kind: 'match', date: d, time: hm(m.time), match: m })
      evs.sort((x, y) => x.time.localeCompare(y.time))
      if (evs.length) out.push({ date: d, events: evs })
    }
    return out
  }, [month, slots, ovr, matches, view])

  const shift = (n: number) => { const d = fromISO(`${month}-01`); d.setMonth(d.getMonth() + n); setMonth(toISO(d).slice(0, 7)) }
  const monthLabel = fromISO(`${month}-01`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })
  const t = today()

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-navy-900">Calendario</h1>
        {canViewAll && (
          <div className="flex rounded-xl bg-slate-100 p-1 text-sm">
            {(['cal', 'stats'] as const).map((k) => (
              <button key={k} onClick={() => setTab(k)} className={`px-3 py-1 rounded-lg ${tab === k ? 'bg-white shadow font-semibold text-navy-900' : 'text-slate-500'}`}>{k === 'cal' ? 'Calendario' : 'Statistiche'}</button>
            ))}
          </div>
        )}
      </div>
      {err && <p className="text-xs text-amber-600">{err}</p>}

      <div className="grid grid-cols-2 gap-2">
      {(['train', 'match'] as const).map((k) => (
        <button key={k} onClick={() => { setView(k); setPanel('') }}
          className={`rounded-2xl py-3 font-bold text-base border-2 transition ${view === k ? 'bg-navy-900 text-white border-navy-900 shadow' : 'bg-white text-navy-900 border-slate-200'}`}>
          {k === 'train' ? '💪 Allenamenti' : '🏐 Partite'}
        </button>
      ))}
      </div>
      {tab === 'stats' ? (view === 'train' ? <Attendance slots={slots} ovr={ovr} /> : <LineupStats matches={matches} />) : (<>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {view === 'train' && <button className="btn-ghost !py-2 text-sm" onClick={() => setPanel(panel === 'slots' ? '' : 'slots')}>Allenamenti fissi</button>}
            <button className="btn-ghost !py-2 text-sm" onClick={() => setPanel(panel === 'match' ? '' : 'match')}>{view === 'train' ? '+ Allenamento extra' : '+ Partita'}</button>
            {view === 'match' && <button className="btn-ghost !py-2 text-sm" onClick={() => setPanel(panel === 'import' ? '' : 'import')}>📥 Importa partite da Excel</button>}
          </div>
        )}
        {panel === 'slots' && <SlotsEditor slots={slots} onDone={() => { load() }} />}
        {panel === 'match' && <AddEvent key={view} initial={view === 'train' ? 'training' : 'match'} onDone={() => { setPanel(''); load() }} />}
        {panel === 'import' && <ImportMatches existing={matches} onDone={() => { setPanel(''); load() }} />}

        <div className="card flex items-center justify-between !py-2">
          <button className="btn-ghost !py-1 !px-3" onClick={() => shift(-1)}>‹</button>
          <div className="font-bold capitalize text-navy-900">{monthLabel}</div>
          <button className="btn-ghost !py-1 !px-3" onClick={() => shift(1)}>›</button>
        </div>

        <div className="space-y-2">
          {days.map(({ date, events }) => (
            <div key={date} className={`card !p-0 overflow-hidden flex ${date < t ? 'opacity-55' : ''} ${date === t ? 'ring-2 ring-rosa' : ''}`}>
              <div className={`w-16 shrink-0 grid place-items-center py-2 ${events.some((e) => e.kind === 'match') ? 'bg-navy-900 text-white' : 'bg-slate-50 text-navy-900'}`}>
                <div className="text-center leading-tight">
                  <div className="text-[11px] uppercase tracking-wide opacity-70">{GIORNI[weekday(date) - 1].slice(0, 3)}</div>
                  <div className="text-xl font-extrabold">{fromISO(date).getDate()}</div>
                </div>
              </div>
              <div className="flex-1 divide-y divide-slate-100">
                {events.map((e, i) => (
                  <div key={i} className="px-3 py-2 flex items-center gap-3">
                    <div className="w-12 text-sm font-semibold text-slate-600">{e.time || '–'}</div>
                    {e.kind === 'training' ? (
                      <div className={`flex-1 min-w-0 ${e.cancelled ? 'line-through text-slate-400' : ''}`}>
                        <div className="font-medium">Allenamento <span className="text-slate-500 font-normal">· {e.venue}</span></div>
                        {(e.note || e.cancelled || e.override) && <div className="text-xs text-rosa no-underline">{e.cancelled ? 'Annullato' : e.override?.slot_id ? 'Variazione' : e.slot ? '' : 'Extra'}{e.note ? ` · ${e.note}` : ''}</div>}
                      </div>
                    ) : (
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-navy-900">🏐 {e.match.home ? 'vs' : '@'} {e.match.opponent}</div>
                        <div className="text-xs text-slate-500">{e.match.home ? 'In casa' : 'Trasferta'}{e.match.venue ? ` · ${e.match.venue}` : ''}{e.match.notes ? ` · ${e.match.notes}` : ''}</div>
                      </div>
                    )}
                    {e.kind === 'match' && canViewAll && <Link to={`/partite/${e.match.id}`} className="text-xs font-semibold text-sky-brand">Formazione</Link>}
                    {canEdit && <button className="text-xs text-slate-400 hover:text-navy-900" onClick={() => setEdit(e)}>modifica</button>}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!days.length && <p className="card text-center text-slate-400">{view === 'train' ? 'Nessun allenamento' : 'Nessuna partita'} in questo mese.</p>}
        </div>
      </>)}
      {edit && <EditEvent ev={edit} onClose={() => { setEdit(null); load() }} />}
    </div>
  )
}

/* ---------------- admin: allenamenti fissi ---------------- */
function SlotsEditor({ slots, onDone }: { slots: TrainingSlot[]; onDone: () => void }) {
  const [rows, setRows] = useState(slots)
  const [msg, setMsg] = useState('')
  useEffect(() => setRows(slots), [slots])
  const save = async () => {
    for (const r of rows) {
      const { error } = r.id.startsWith('new')
        ? await supabase.from('training_slots').insert({ weekday: r.weekday, time: r.time, venue: r.venue, active: r.active })
        : await supabase.from('training_slots').update({ weekday: r.weekday, time: r.time, venue: r.venue, active: r.active }).eq('id', r.id)
      if (error) { setMsg('Errore: ' + error.message); return }
    }
    setMsg('✓ Salvato'); onDone()
  }
  const del = async (r: TrainingSlot) => {
    if (!r.id.startsWith('new')) {
      if (!confirm('Eliminare questo allenamento fisso? Spariranno anche le sue variazioni.')) return
      await supabase.from('training_slots').delete().eq('id', r.id)
    }
    setRows(rows.filter((x) => x !== r)); onDone()
  }
  return (
    <div className="card space-y-3">
      <p className="text-sm text-slate-500">Allenamenti che si ripetono ogni settimana. Per cambiare un solo giorno usa "modifica" sull'allenamento nel calendario.</p>
      {rows.map((r, i) => (
        <div key={r.id} className="flex flex-wrap items-center gap-2">
          <select className="input !w-36" value={r.weekday} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, weekday: +e.target.value } : x)))}>
            {GIORNI.map((g, k) => <option key={g} value={k + 1}>{g}</option>)}
          </select>
          <input type="time" className="input !w-32" value={hm(r.time)} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)))} />
          <input className="input !w-44" placeholder="Palestra" value={r.venue} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, venue: e.target.value } : x)))} />
          <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={r.active} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} /> attivo</label>
          <button className="text-xs text-slate-400 hover:text-rosa" onClick={() => del(r)}>elimina</button>
        </div>
      ))}
      <div className="flex gap-2 items-center">
        <button className="btn-ghost !py-2 text-sm" onClick={() => setRows([...rows, { id: 'new' + Math.random(), weekday: 3, time: '20:30', venue: '', active: true }])}>+ Aggiungi</button>
        <button className="btn-primary !py-2 text-sm" onClick={save}>Salva</button>
        <span className="text-sm text-slate-500">{msg}</span>
      </div>
    </div>
  )
}

/* ---------------- admin: nuova partita o allenamento extra ---------------- */
function AddEvent({ onDone, initial = 'match' }: { onDone: () => void; initial?: 'match' | 'training' }) {
  const [kind, setKind] = useState<'match' | 'training'>(initial)
  const [f, setF] = useState({ date: today(), time: '', opponent: '', home: true, venue: '', notes: '' })
  const [msg, setMsg] = useState('')
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = kind === 'match'
      ? await supabase.from('matches').insert({ date: f.date, time: f.time || null, opponent: f.opponent, home: f.home, venue: f.venue || null, notes: f.notes || null })
      : await supabase.from('training_overrides').insert({ date: f.date, slot_id: null, time: f.time || null, venue: f.venue || null, note: f.notes || null, cancelled: false })
    if (error) setMsg('Errore: ' + error.message); else onDone()
  }
  return (
    <form onSubmit={add} className="card grid gap-3 md:grid-cols-3 md:items-end">
      <div className="md:col-span-3 flex gap-2">
        {(['match', 'training'] as const).map((k) => <button type="button" key={k} onClick={() => setKind(k)} className={`px-3 py-1.5 rounded-lg text-sm ${kind === k ? 'bg-navy-900 text-white' : 'bg-slate-100'}`}>{k === 'match' ? 'Partita' : 'Allenamento extra'}</button>)}
      </div>
      <div><label className="label">Data</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
      <div><label className="label">Ora</label><input type="time" className="input" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
      {kind === 'match' && <>
        <div><label className="label">Avversaria</label><input className="input" required value={f.opponent} onChange={(e) => setF({ ...f, opponent: e.target.value })} /></div>
        <div><label className="label">Dove</label>
          <select className="input" value={f.home ? 'c' : 't'} onChange={(e) => setF({ ...f, home: e.target.value === 'c' })}><option value="c">In casa</option><option value="t">In trasferta</option></select></div>
      </>}
      <div><label className="label">Palestra</label><input className="input" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></div>
      <div><label className="label">Note</label><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
      <button className="btn-accent">Aggiungi</button>
      {msg && <p className="text-sm text-rosa md:col-span-3">{msg}</p>}
    </form>
  )
}

/* ---------------- admin: modifica un evento ---------------- */
function EditEvent({ ev, onClose }: { ev: Ev; onClose: () => void }) {
  const m = ev.kind === 'match' ? ev.match : null
  const [f, setF] = useState(() => ev.kind === 'match'
    ? { date: ev.date, time: ev.time, venue: m!.venue ?? '', note: m!.notes ?? '', opponent: m!.opponent, home: m!.home, cancelled: false }
    : { date: ev.date, time: ev.time, venue: ev.venue, note: ev.note ?? '', opponent: '', home: true, cancelled: ev.cancelled })
  const [msg, setMsg] = useState('')

  const save = async () => {
    let error
    if (ev.kind === 'match') {
      ({ error } = await supabase.from('matches').update({ date: f.date, time: f.time || null, venue: f.venue || null, notes: f.note || null, opponent: f.opponent, home: f.home }).eq('id', ev.match.id!))
    } else if (ev.slot) {
      const row = { date: ev.date, slot_id: ev.slot.id, cancelled: f.cancelled, time: f.time || null, venue: f.venue || null, note: f.note || null }
      ;({ error } = await supabase.from('training_overrides').upsert(row, { onConflict: 'date,slot_id' }))
    } else {
      ({ error } = await supabase.from('training_overrides').update({ date: f.date, cancelled: f.cancelled, time: f.time || null, venue: f.venue || null, note: f.note || null }).eq('id', ev.override!.id!))
    }
    if (error) setMsg('Errore: ' + error.message); else onClose()
  }
  const remove = async () => {
    if (ev.kind === 'match') {
      if (!confirm('Eliminare questa partita (e la sua formazione)?')) return
      await supabase.from('matches').delete().eq('id', ev.match.id!)
    } else if (ev.override) {
      await supabase.from('training_overrides').delete().eq('id', ev.override.id!)
    }
    onClose()
  }
  return (
    <div className="fixed inset-0 z-30 bg-navy-950/40 grid place-items-end md:place-items-center p-3" onClick={onClose}>
      <div className="card w-full max-w-md space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="font-bold text-navy-900">{ev.kind === 'match' ? 'Modifica partita' : `Allenamento del ${fmt(ev.date, { weekday: 'long', day: 'numeric', month: 'long' })}`}</div>
        {ev.kind === 'match' && <>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Data</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
            <div><label className="label">Dove</label><select className="input" value={f.home ? 'c' : 't'} onChange={(e) => setF({ ...f, home: e.target.value === 'c' })}><option value="c">In casa</option><option value="t">In trasferta</option></select></div>
          </div>
          <div><label className="label">Avversaria</label><input className="input" value={f.opponent} onChange={(e) => setF({ ...f, opponent: e.target.value })} /></div>
        </>}
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label">Ora</label><input type="time" className="input" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
          <div><label className="label">Palestra</label><input className="input" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></div>
        </div>
        <div><label className="label">Nota (la vedono le atlete)</label><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        {ev.kind === 'training' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.cancelled} onChange={(e) => setF({ ...f, cancelled: e.target.checked })} /> Allenamento annullato</label>}
        {msg && <p className="text-sm text-rosa">{msg}</p>}
        <div className="flex gap-2 items-center">
          <button className="btn-primary" onClick={save}>Salva</button>
          <button className="btn-ghost" onClick={onClose}>Chiudi</button>
          {(ev.kind === 'match' || ev.override) && <button className="ml-auto text-xs text-slate-400 hover:text-rosa" onClick={remove}>{ev.kind === 'match' ? 'Elimina partita' : ev.slot ? 'Ripristina orario fisso' : 'Elimina allenamento extra'}</button>}
        </div>
      </div>
    </div>
  )
}

/* ---------------- admin: import partite ---------------- */
function ImportMatches({ existing, onDone }: { existing: Match[]; onDone: () => void }) {
  const [team, setTeam] = useState(() => localStorage.getItem('odv_team_name') ?? '')
  const [sheets, setSheets] = useState<{ sheet: string; data: unknown[][] }[] | null>(null)
  const [sheet, setSheet] = useState('')
  const [msg, setMsg] = useState('')
  const parsed: ParsedMatch[] = useMemo(() => {
    const s = sheets?.find((x) => x.sheet === sheet)
    return s ? parseMatchesSheet(s.data, team) : []
  }, [sheets, sheet, team])
  const isDup = (p: ParsedMatch) => existing.some((m) => m.date === p.date && m.opponent.toLowerCase() === p.opponent.toLowerCase())
  const [skip, setSkip] = useState<Set<number>>(new Set())

  const onFile = async (file: File) => {
    const { default: readExcelFile } = await import('read-excel-file/browser')
    const sh = (await readExcelFile(file)) as unknown as { sheet: string; data: unknown[][] }[]
    setSheets(sh); setSheet(sh[0].sheet); setSkip(new Set())
  }
  const save = async () => {
    localStorage.setItem('odv_team_name', team)
    const rows = parsed.filter((p, i) => !skip.has(i) && !isDup(p) && p.date && p.opponent)
      .map((p) => ({ date: p.date, time: p.time || null, opponent: p.opponent, home: p.home, venue: p.venue || null, notes: p.notes || null }))
    if (!rows.length) { setMsg('Niente da importare.'); return }
    const { error } = await supabase.from('matches').insert(rows)
    if (error) setMsg('Errore: ' + error.message); else onDone()
  }
  return (
    <div className="card space-y-3">
      <p className="text-sm text-slate-500">
        Il file deve avere una riga di intestazione con almeno <b>Data</b> e <b>Avversaria</b> (oppure <b>Squadra casa</b> e <b>Squadra ospite</b>, come nei calendari federali).
        Colonne facoltative: <b>Ora</b>, <b>Casa/Trasferta</b>, <b>Palestra</b>, <b>Note</b>. Le partite già presenti (stessa data e avversaria) vengono saltate.
      </p>
      <div className="flex flex-wrap gap-3 items-end">
        <label className="btn-ghost cursor-pointer">Scegli file .xlsx<input type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
        {sheets && sheets.length > 1 && <div><label className="label">Foglio</label><select className="input" value={sheet} onChange={(e) => setSheet(e.target.value)}>{sheets.map((s) => <option key={s.sheet}>{s.sheet}</option>)}</select></div>}
        <div><label className="label">Nome della nostra squadra nel file</label><input className="input" placeholder="serve solo con Casa/Ospite" value={team} onChange={(e) => setTeam(e.target.value)} /></div>
      </div>
      {sheets && (parsed.length ? (
        <>
          <div className="divide-y divide-slate-100 text-sm max-h-96 overflow-auto">
            {parsed.map((p, i) => {
              const dup = isDup(p), bad = !p.date || !p.opponent
              return (
                <label key={i} className={`flex items-center gap-3 py-1.5 ${dup || bad ? 'opacity-50' : ''}`}>
                  <input type="checkbox" disabled={dup || bad} checked={!dup && !bad && !skip.has(i)} onChange={() => { const n = new Set(skip); if (n.has(i)) n.delete(i); else n.add(i); setSkip(n) }} />
                  <span className="w-24">{p.date ? fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' }) : '⚠ data?'}</span>
                  <span className="w-12">{p.time}</span>
                  <span className="flex-1">{p.home ? 'vs' : '@'} {p.opponent || '⚠ avversaria?'} <span className="text-slate-400">{p.venue}</span></span>
                  {dup && <span className="text-xs">già presente</span>}
                </label>
              )
            })}
          </div>
          <div className="flex gap-2 items-center"><button className="btn-accent" onClick={save}>Importa</button><span className="text-sm text-rosa">{msg}</span></div>
        </>
      ) : <p className="text-sm text-rosa">Non trovo le colonne Data e Avversaria (o Casa/Ospite) in questo foglio.</p>)}
    </div>
  )
}

/* ---------------- statistiche formazioni ---------------- */
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + '%' : '–')

function LineupStats({ matches }: { matches: Match[] }) {
  const { athletes } = useAthletes()
  const [rows, setRows] = useState<LineupRow[]>([])
  useEffect(() => { supabase.from('match_lineups').select('*').then(({ data }) => setRows((data ?? []) as LineupRow[])) }, [])
  const withLineup = new Set(rows.map((r) => r.match_id))
  const played = matches.filter((m) => withLineup.has(m.id!))
  const stat = athletes.map((a) => {
    const mine = rows.filter((r) => r.athlete_id === a.id)
    const tit = mine.filter((r) => r.status === 'titolare').length
    const ent = mine.filter((r) => r.status === 'entrata').length
    const pan = Math.max(0, played.length - tit - ent)
    return { a, tit, ent, pan }
  }).sort((x, y) => y.tit - x.tit || y.ent - x.ent)
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">Partite con formazione inserita: <b>{played.length}</b>. Visibile solo a te e allo staff. Titolare include il libero; "non entrata" conta anche le assenze. % in campo = titolare + entrata.</p>
      <div className="card !p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr>
            <th className="p-2 text-left">Atleta</th><th className="p-2">Titolare</th><th className="p-2">Entrata</th><th className="p-2">Non entrata</th><th className="p-2">% titolare</th><th className="p-2">% entrata</th><th className="p-2">% in campo</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {stat.map(({ a, tit, ent, pan }) => (
              <tr key={a.id}>
                <td className="p-2 font-semibold text-navy-900">{displayName(a)} <span className="text-xs font-normal text-slate-400">{a.position ?? ''}</span></td>
                <td className="p-2 text-center font-bold">{tit}</td><td className="p-2 text-center">{ent}</td><td className="p-2 text-center text-slate-400">{pan}</td>
                <td className="p-2 text-center">{pct(tit, played.length)}</td>
                <td className="p-2 text-center">{pct(ent, played.length)}</td>
                <td className="p-2 text-center font-semibold text-navy-900">{pct(tit + ent, played.length)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ---------------- presenze agli allenamenti ---------------- */
function Attendance({ slots, ovr }: { slots: TrainingSlot[]; ovr: TrainingOverride[] }) {
  const { athletes } = useAthletes()
  const [logs, setLogs] = useState<SessionLog[]>([])
  useEffect(() => { supabase.from('session_logs').select('athlete_id,date,absent,rpe_total,rpe_weights').then(({ data }) => setLogs((data ?? []) as SessionLog[])) }, [])
  const t = today()
  // inizio: 1 settembre della stagione, ma non prima del primo dato inserito nell'app
  const y = +t.slice(0, 4) - (+t.slice(5, 7) < 8 ? 1 : 0)
  const firstLog = logs.map((l) => l.date).sort()[0]
  const start = firstLog && firstLog > `${y}-09-01` ? firstLog : `${y}-09-01`
  const dates: string[] = []
  for (let d = start; d <= t; d = addDays(d, 1)) {
    const held = slots.some((sl) => sl.active && sl.weekday === weekday(d) && !ovr.find((o) => o.date === d && o.slot_id === sl.id)?.cancelled)
      || ovr.some((o) => o.date === d && !o.slot_id && !o.cancelled)
    if (held) dates.push(d)
  }
  const set = new Set(dates)
  const rows = athletes.map((a) => {
    const mine = logs.filter((l) => l.athlete_id === a.id && set.has(l.date))
    const pres = mine.filter((l) => !l.absent && (l.rpe_total !== null || l.rpe_weights !== null)).length
    const abs = mine.filter((l) => l.absent).length
    return { a, pres, abs, none: dates.length - pres - abs }
  }).sort((x, y2) => y2.pres - x.pres)
  if (!slots.length) return null
  return (
    <div className="space-y-2">
      <div className="font-bold text-navy-900">Presenze agli allenamenti</div>
      <p className="text-sm text-slate-500">Dal {fmt(start, { day: 'numeric', month: 'long' })} a oggi: <b>{dates.length}</b> allenamenti in calendario (annullati esclusi).</p>
      <div className="card !p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr>
            <th className="p-2 text-left">Atleta</th><th className="p-2">Presente</th><th className="p-2">Assente</th><th className="p-2">Non compilato</th><th className="p-2">% presenze</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ a, pres, abs, none }) => {
              const pct = dates.length ? Math.round((pres / dates.length) * 100) : 0
              return (
                <tr key={a.id}>
                  <td className="p-2 font-semibold text-navy-900">{displayName(a)}</td>
                  <td className="p-2 text-center font-bold">{pres}</td><td className="p-2 text-center">{abs}</td><td className="p-2 text-center text-slate-400">{none}</td>
                  <td className="p-2"><div className="flex items-center gap-2"><div className="flex-1 h-2 rounded bg-slate-100 min-w-12"><div className="h-2 rounded bg-sky-brand" style={{ width: pct + '%' }} /></div><span className="w-9 text-right text-xs font-semibold">{pct}%</span></div></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">Presente = ha inserito un RPE quel giorno. Assente = ha spuntato "non ero presente". Non compilato = nessun dato: può essere una presenza dimenticata, quindi la % è una stima per difetto.</p>
    </div>
  )
}
