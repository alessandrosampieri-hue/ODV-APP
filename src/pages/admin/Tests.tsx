import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { fmt, today } from '../../lib/dates'
import { displayName, useAthletes } from '../../lib/useAthletes'
import { INPUT_TESTS, parseCoachTemplate, sideLabel, type ImportedRow, type TestResult, type TestSession } from '../../lib/tests'
import { uid } from '../../lib/blocks'
import { useRole } from '../../lib/auth'
import TestAnalytics from '../../components/TestAnalytics'

const PHASES: Record<string, string> = { inizio: 'Inizio stagione', meta: 'Metà stagione', fine: 'Fine stagione', altro: 'Altro' }

export function AdminTests() {
  const nav = useNavigate()
  const { canEdit } = useRole()
  const [list, setList] = useState<TestSession[]>([])
  const [tab, setTab] = useState<'sessioni' | 'analisi'>('analisi')
  const [f, setF] = useState({ name: '', phase: 'meta', date: today() })
  useEffect(() => { supabase.from('test_sessions').select('*').order('date').then(({ data }) => setList((data ?? []) as TestSession[])) }, [])
  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    const id = uid()
    const { error } = await supabase.from('test_sessions').insert({ id, ...f, name: f.name || PHASES[f.phase] })
    if (!error) nav(`/test/${id}`)
  }
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-navy-900">Test</h1>
        <div className="flex rounded-xl bg-slate-100 p-1 text-sm">
          {(['analisi', 'sessioni'] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)} className={`px-3 py-1 rounded-lg capitalize ${tab === k ? 'bg-white shadow font-semibold text-navy-900' : 'text-slate-500'}`}>{k}</button>
          ))}
        </div>
      </div>
      {tab === 'analisi' ? <TestAnalytics /> : <>
      {canEdit && <form onSubmit={create} className="card grid gap-3 md:grid-cols-4 md:items-end">
        <div><label className="label">Momento</label>
          <select className="input" value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })}>
            {Object.entries(PHASES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div><label className="label">Nome (facoltativo)</label><input className="input" placeholder="es. T1 – dicembre" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Data</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <button className="btn-accent">+ Nuova sessione di test</button>
      </form>}
      <div className="grid gap-3 md:grid-cols-3">
        {list.map((s) => (
          <Link key={s.id} to={`/test/${s.id}`} className="card hover:ring-rosa/50">
            <div className="text-xs uppercase tracking-wider text-rosa font-bold">{PHASES[s.phase] ?? s.phase}</div>
            <div className="font-bold text-navy-900">{s.name}</div>
            <div className="text-sm text-slate-500">{fmt(s.date, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          </Link>
        ))}
        {!list.length && <p className="text-sm text-slate-400">Nessuna sessione di test. Creane una, poi inserisci i valori o importali dal tuo Excel.</p>}
      </div>
      </>}
    </div>
  )
}

const cols = INPUT_TESTS.flatMap((t) => t.sides.flatMap((side) => Array.from({ length: t.trials }, (_, i) => ({ t, side, trial: i + 1 }))))
const key = (a: string, code: string, side: string, trial: number) => `${a}|${code}|${side}|${trial}`
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

export function AdminTestSession() {
  const { id } = useParams()
  const { canEdit } = useRole()
  const nav = useNavigate()
  const { athletes } = useAthletes()
  const [session, setSession] = useState<TestSession | null>(null)
  const [orig, setOrig] = useState<Record<string, number>>({})
  const [vals, setVals] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState('')
  const [imp, setImp] = useState<{ sheets: { sheet: string; data: unknown[][] }[]; sheet: string; rows: ImportedRow[]; map: Record<number, string> } | null>(null)

  const load = async () => {
    const { data: s } = await supabase.from('test_sessions').select('*').eq('id', id!).single()
    setSession(s as TestSession)
    const { data } = await supabase.from('test_results').select('*').eq('test_session_id', id!)
    const o: Record<string, number> = {}
    for (const r of (data ?? []) as TestResult[]) o[key(r.athlete_id, r.test_code, r.side, r.trial)] = Number(r.value)
    setOrig(o); setVals(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v).replace('.', ',')])))
  }
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = useMemo(() => {
    const keys = new Set([...Object.keys(orig), ...Object.keys(vals)])
    return [...keys].filter((k) => {
      const v = vals[k]?.trim() ? +vals[k].replace(',', '.') : null
      return v !== (orig[k] ?? null)
    })
  }, [orig, vals])

  const save = async () => {
    setMsg('Salvataggio…')
    const up: object[] = [], del: string[][] = []
    for (const k of dirty) {
      const [a, code, side, trial] = k.split('|')
      const raw = vals[k]?.trim()
      if (raw) {
        const v = +raw.replace(',', '.')
        if (Number.isNaN(v)) { setMsg(`Valore non valido: "${raw}"`); return }
        up.push({ test_session_id: id, athlete_id: a, test_code: code, side, trial: +trial, value: v })
      } else del.push([a, code, side, trial])
    }
    if (up.length) {
      const { error } = await supabase.from('test_results').upsert(up, { onConflict: 'test_session_id,athlete_id,test_code,side,trial' })
      if (error) { setMsg('Errore: ' + error.message); return }
    }
    for (const [a, code, side, trial] of del) {
      await supabase.from('test_results').delete().match({ test_session_id: id, athlete_id: a, test_code: code, side, trial: +trial })
    }
    await load(); setMsg(`✓ Salvati ${up.length} valori${del.length ? `, cancellati ${del.length}` : ''}`)
  }

  const updSession = async (patch: Partial<TestSession>) => {
    if (!session) return
    setSession({ ...session, ...patch })
    await supabase.from('test_sessions').update(patch).eq('id', session.id)
  }

  // ---------- import da Excel ----------
  const onFile = async (file: File) => {
    setMsg('Lettura del file…')
    const { default: readExcelFile } = await import('read-excel-file/browser')
    const sheets = (await readExcelFile(file)) as unknown as { sheet: string; data: unknown[][] }[]
    setMsg('')
    pickSheet(sheets, sheets[0].sheet)
  }
  const pickSheet = (sheets: { sheet: string; data: unknown[][] }[], name: string) => {
    const rows = parseCoachTemplate(sheets.find((s) => s.sheet === name)!.data)
    const map: Record<number, string> = {}
    rows.forEach((r, i) => {
      const cands = athletes.filter((a) => {
        const n = norm(a.full_name || a.username)
        return n.includes(norm(r.first)) && (!r.last || n.includes(norm(r.last)))
      })
      const loose = athletes.filter((a) => norm(a.full_name || a.username).startsWith(norm(r.first).slice(0, 3)))
      map[i] = cands.length === 1 ? cands[0].id : !r.last && loose.length === 1 ? loose[0].id : ''
    })
    setImp({ sheets, sheet: name, rows, map })
  }
  const applyImport = async () => {
    if (!imp || !session) return
    // il reach si misura solo al primo test: nelle sessioni successive non si importa
    const { data: earlier } = await supabase.from('test_sessions').select('id').lt('date', session.date).limit(1)
    const skipReach = !!earlier?.length
    const next = { ...vals }; let n = 0
    imp.rows.forEach((r, i) => {
      const a = imp.map[i]; if (!a) return
      for (const v of r.values) { if (skipReach && v.code.startsWith('reach')) continue; next[key(a, v.code, v.side, v.trial)] = String(v.value).replace('.', ','); n++ }
    })
    setVals(next); setImp(null); setMsg(`Importati ${n} valori nella griglia${skipReach ? ' (reach esclusi: vale quello del primo test)' : ''}: controlla e premi Salva.`)
  }

  const deleteSession = async () => {
    if (!confirm('Eliminare questa sessione di test e tutti i suoi valori?')) return
    await supabase.from('test_sessions').delete().eq('id', id!); nav('/test')
  }

  if (!session) return null
  return (
    <div className="space-y-4">
      <Link to="/test" className="text-sm text-sky-brand">‹ Test</Link>
      {!canEdit && <h1 className="text-2xl font-extrabold text-navy-900">{session.name} <span className="text-base font-normal text-slate-500">{fmt(session.date, { day: 'numeric', month: 'long', year: 'numeric' })}</span></h1>}
      {canEdit && <><div className="card grid gap-3 md:grid-cols-4 md:items-end">
        <div className="md:col-span-2"><label className="label">Nome</label><input className="input font-semibold" value={session.name} onChange={(e) => updSession({ name: e.target.value })} /></div>
        <div><label className="label">Momento</label>
          <select className="input" value={session.phase} onChange={(e) => updSession({ phase: e.target.value })}>
            {Object.entries(PHASES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div><label className="label">Data</label><input type="date" className="input" value={session.date} onChange={(e) => updSession({ date: e.target.value })} /></div>
      </div>

      <div className="card flex flex-wrap items-center gap-3">
        <label className="btn-ghost cursor-pointer">📥 Importa dal mio Excel
          <input type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        <span className="text-xs text-slate-500">Usa il tuo modello (righe da 3, colonne come in "Valori"). Prima di salvare vedi l'anteprima.</span>
      </div></>}

      {imp && (
        <div className="card space-y-3 ring-2 ring-sky-brand/40">
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="label">Foglio</label>
              <select className="input" value={imp.sheet} onChange={(e) => pickSheet(imp.sheets, e.target.value)}>
                {imp.sheets.map((s) => <option key={s.sheet}>{s.sheet}</option>)}
              </select></div>
            <p className="text-sm text-slate-500">Abbina ogni riga del file a un'atleta dell'app. Le righe senza abbinamento vengono ignorate.</p>
          </div>
          <div className="divide-y divide-slate-100">
            {imp.rows.map((r, i) => (
              <div key={i} className="py-1.5 flex items-center gap-3 text-sm">
                <span className="w-44 truncate"><b>{r.first} {r.last}</b> <span className="text-slate-400">{r.role}</span></span>
                <span className="w-20 text-xs text-slate-400">{r.values.length} valori</span>
                <select className="input !py-1 !w-48" value={imp.map[i]} onChange={(e) => setImp({ ...imp, map: { ...imp.map, [i]: e.target.value } })}>
                  <option value="">— ignora —</option>
                  {athletes.map((a) => <option key={a.id} value={a.id}>{displayName(a)}</option>)}
                </select>
              </div>
            ))}
          </div>
          <div className="flex gap-2"><button className="btn-primary" onClick={applyImport}>Metti nella griglia</button><button className="btn-ghost" onClick={() => setImp(null)}>Annulla</button></div>
        </div>
      )}

      <div className="card !p-0 overflow-x-auto">
        <table className="text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="sticky left-0 bg-slate-50 p-2 text-left" rowSpan={2}>Atleta</th>
              {INPUT_TESTS.map((t) => <th key={t.code} colSpan={t.sides.length * t.trials} className="p-1.5 border-l border-slate-200 font-semibold">{t.label}<div className="font-normal">{t.unit}</div></th>)}
            </tr>
            <tr>{cols.map((c) => <th key={c.t.code + c.side + c.trial} className="p-1 font-normal border-l border-slate-200">{[sideLabel(c.side), c.t.trials > 1 ? `prova ${c.trial}` : ''].filter(Boolean).join(' ') || ' '}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {athletes.map((a) => (
              <tr key={a.id}>
                <td className="sticky left-0 bg-white p-2 font-semibold text-navy-900 whitespace-nowrap">{displayName(a)}</td>
                {cols.map((c) => {
                  const k = key(a.id, c.t.code, c.side, c.trial)
                  const changed = dirty.includes(k)
                  return (
                    <td key={k} className="p-0.5 border-l border-slate-100">
                      <input className={`w-16 rounded-md px-1.5 py-1 text-center outline-none focus:ring-2 focus:ring-sky-brand ${changed ? 'bg-amber-50 ring-1 ring-amber-300' : 'bg-transparent'}`}
                        inputMode="decimal" readOnly={!canEdit} value={vals[k] ?? ''} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && <><div className="sticky bottom-20 md:bottom-4 z-10">
        <div className={`card flex items-center gap-3 shadow-lg ${dirty.length ? 'ring-2 ring-rosa' : ''}`}>
          <span className="flex-1 text-sm text-slate-600">{msg || (dirty.length ? `${dirty.length} valori da salvare (in giallo)` : 'Tutto salvato')}</span>
          <button className="btn-accent" onClick={save} disabled={!dirty.length}>Salva</button>
        </div>
      </div>
      <div className="text-center"><button onClick={deleteSession} className="text-xs text-slate-400 hover:text-rosa">Elimina sessione di test</button></div></>}
    </div>
  )
}
