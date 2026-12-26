import { useEffect, useMemo, useState } from 'react'
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'
import { fmt } from '../lib/dates'
import { ASYM, TESTS, asymClass, asymmetry, fmtVal, sideLabel, valueFor, type TestDef, type TestResult, type TestSession } from '../lib/tests'
import type { Profile } from '../lib/types'
import { displayName, useAthletes } from '../lib/useAthletes'

const NAVY = '#0f2547', SKY = '#2f8fe0', ROSA = '#ec4f93', GREEN = '#10b981', RED = '#f43f5e', GREY = '#94a3b8', GRIDC = '#e2e8f0'
const JUMPS = new Set(['spike_jump_cm', 'block_jump_cm', 'elev_spike_cm', 'elev_block_cm'])
const SKIP = new Set(['height_shoes_cm', 'weight_shoes_kg', 'reach1_cm', 'reach2_cm', 'squat_load_kg', 'squat_reps', 'squat_rpe'])

interface Metric { key: string; t: TestDef; side: string; label: string }
const METRICS: Metric[] = TESTS.filter((t) => !SKIP.has(t.code)).flatMap((t) =>
  t.sides.map((side) => ({ key: `${t.code}|${side}`, t, side, label: `${t.label}${side ? ' ' + sideLabel(side) : ''}` })))

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
const sd = (a: number[]) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) }
/** variazione "migliore" positiva per tutti i test con una direzione */
const signed = (t: TestDef, d: number) => (t.better === 'down' ? -d : d)

export default function TestAnalytics() {
  const { athletes } = useAthletes()
  const [sessions, setSessions] = useState<TestSession[]>([])
  const [results, setResults] = useState<TestResult[]>([])
  const [mk, setMk] = useState(METRICS.find((m) => m.t.code === 'elev_spike_cm')!.key)
  const [a, setA] = useState(''); const [b, setB] = useState('')
  const [who, setWho] = useState('')

  useEffect(() => {
    supabase.from('test_sessions').select('*').order('date').then(({ data }) => {
      const s = (data ?? []) as TestSession[]; setSessions(s)
      if (s.length) { setA(s[0].id); setB(s[s.length - 1].id) }
    })
    supabase.from('test_results').select('*').then(({ data }) => setResults((data ?? []) as TestResult[]))
  }, [])

  /** valori[atleta][sessione][metrica] */
  const values = useMemo(() => {
    const out = new Map<string, Map<string, Map<string, number>>>()
    for (const p of athletes) {
      const mine = results.filter((r) => r.athlete_id === p.id)
      const bySes = new Map<string, Map<string, number>>()
      const first = (code: string) => { for (const s of sessions) { const v = valueFor(mine.filter((r) => r.test_session_id === s.id), code, ''); if (v !== null) return v } return null }
      const base = { r1: first('reach1_cm'), r2: first('reach2_cm') }
      for (const s of sessions) {
        const rs = mine.filter((r) => r.test_session_id === s.id)
        const m = new Map<string, number>()
        for (const x of METRICS) { const v = valueFor(rs, x.t.code, x.side, base); if (v !== null) m.set(x.key, v) }
        bySes.set(s.id, m)
      }
      out.set(p.id, bySes)
    }
    return out
  }, [athletes, results, sessions])

  const metric = METRICS.find((m) => m.key === mk)!
  const pool = (m: Metric) => athletes.filter((p) => !(JUMPS.has(m.t.code) && p.position === 'libero'))
  const val = (p: Profile, s: string, m: Metric) => values.get(p.id)?.get(s)?.get(m.key)

  const sessionStats = (m: Metric) => sessions.map((s) => {
    const v = pool(m).map((p) => val(p, s.id, m)).filter((x): x is number => x !== undefined)
    if (!v.length) return { s, n: 0, mean: NaN, sd: NaN, cv: NaN, min: NaN, max: NaN }
    const mu = mean(v), d = sd(v)
    return { s, n: v.length, mean: mu, sd: d, cv: (d / Math.abs(mu)) * 100, min: Math.min(...v), max: Math.max(...v) }
  })

  const change = (m: Metric) => {
    const sa = sessionStats(m).find((x) => x.s.id === a)
    const swc = sa && !Number.isNaN(sa.sd) ? 0.2 * sa.sd : NaN
    const rows = pool(m).map((p) => {
      const va = val(p, a, m), vb = val(p, b, m)
      if (va === undefined || vb === undefined) return null
      const d = vb - va
      return { p, va, vb, d, pct: (d / Math.abs(va)) * 100, good: m.t.better ? signed(m.t, d) : 0 }
    }).filter((x): x is NonNullable<typeof x> => !!x)
    const ds = rows.map((r) => r.d)
    const md = ds.length ? mean(ds) : NaN
    return {
      rows, swc, n: rows.length, meanD: md, sdD: sd(ds),
      es: sa && sa.sd ? md / sa.sd : NaN,
      improved: m.t.better ? rows.filter((r) => r.good > swc).length : NaN,
      worse: m.t.better ? rows.filter((r) => r.good < -swc).length : NaN,
    }
  }

  if (!sessions.length) return <p className="card text-sm text-slate-500">Nessuna sessione di test.</p>
  const st = sessionStats(metric)
  const ch = change(metric)
  const dec = metric.t.decimals
  const nameA = sessions.find((s) => s.id === a)?.name ?? '', nameB = sessions.find((s) => s.id === b)?.name ?? ''

  return (
    <div className="space-y-4">
      {/* controlli */}
      <div className="card grid gap-3 md:grid-cols-3 md:items-end">
        <div><label className="label">Test</label>
          <select className="input" value={mk} onChange={(e) => setMk(e.target.value)}>
            {METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select></div>
        <div><label className="label">Confronta da</label>
          <select className="input" value={a} onChange={(e) => setA(e.target.value)}>{sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div><label className="label">a</label>
          <select className="input" value={b} onChange={(e) => setB(e.target.value)}>{sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        {JUMPS.has(metric.t.code) && <p className="md:col-span-3 text-xs text-slate-400">Salti ed elevazioni: liberi esclusi.</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* media squadra ± DS + singole atlete */}
        <div className="card min-w-0 overflow-hidden">
          <div className="font-bold text-navy-900">Squadra nel tempo</div>
          <div className="text-xs text-slate-400 mb-2">media (rosa) con fascia ± deviazione standard ({metric.t.unit}); linee grigie = singole atlete</div>
          <ResponsiveContainer width="100%" height={230}>
            <ComposedChart data={st.filter((x) => x.n).map((x) => ({
              name: x.s.name, mean: +x.mean.toFixed(2), err: Number.isNaN(x.sd) ? 0 : +x.sd.toFixed(2), band: Number.isNaN(x.sd) ? null : [+(x.mean - x.sd).toFixed(2), +(x.mean + x.sd).toFixed(2)],
              ...Object.fromEntries(pool(metric).map((p) => [p.id, val(p, x.s.id, metric) ?? null])),
            }))} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={GRIDC} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} padding={{ left: 24, right: 24 }} />
              <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} reversed={metric.t.better === 'down'} />
              <Tooltip content={({ active, payload, label }) => active && payload?.length ? (
                <div className="rounded-lg bg-white shadow p-2 text-xs ring-1 ring-slate-200"><b>{label}</b><br />Media {fmtVal(Number(payload.find((x) => x.dataKey === 'mean')?.value), dec)} ± {fmtVal(Number(payload.find((x) => x.dataKey === 'mean')?.payload.err), dec)}</div>) : null} />
              <Area dataKey="band" stroke="none" fill={SKY} fillOpacity={0.15} isAnimationActive={false} />
              {pool(metric).map((p) => (
                <Line key={p.id} dataKey={p.id} name={displayName(p)} stroke="#cbd5e1" strokeWidth={1} dot={{ r: 2, fill: '#cbd5e1' }} connectNulls isAnimationActive={false} />
              ))}
              <Line dataKey="mean" name="Media" stroke={ROSA} strokeWidth={3} dot={{ r: 5, fill: ROSA }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <Help>La linea rosa è la media della squadra a ogni test. La fascia azzurra è la deviazione standard: più è larga, più le atlete sono diverse tra loro. Le linee grigie sono le singole atlete: se salgono quasi tutte, il miglioramento è di squadra; se si incrociano, le risposte sono individuali.{metric.t.better === 'down' ? ' Per questo test l\'asse è capovolto: più in alto = tempo/valore più basso = meglio.' : ''}</Help>
        </div>

        {/* variazione individuale */}
        <div className="card min-w-0 overflow-hidden">
          <div className="font-bold text-navy-900">Variazione {nameA} → {nameB}</div>
          <div className="text-xs text-slate-400 mb-2">
            {metric.t.better ? 'verde = migliorata oltre la soglia, rosso = peggiorata oltre la soglia, grigio = dentro la soglia (fascia)' : 'nessuna direzione "migliore" per questo test'}
          </div>
          {ch.rows.length ? (
            <ResponsiveContainer width="100%" height={Math.max(160, ch.rows.length * 24 + 30)}>
              <BarChart layout="vertical" data={[...ch.rows].sort((x, y) => y.good - x.good || y.d - x.d).map((r) => ({ name: displayName(r.p).split(' ')[0], d: +r.d.toFixed(2), good: r.good }))} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={GRIDC} horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => `${v} ${metric.t.unit}`} />
                {!Number.isNaN(ch.swc) && <ReferenceArea x1={-ch.swc} x2={ch.swc} fill="#e2e8f0" fillOpacity={0.6} />}
                <ReferenceLine x={0} stroke={NAVY} />
                <Bar dataKey="d" name="Δ" isAnimationActive={false} radius={3}>
                  {[...ch.rows].sort((x, y) => y.good - x.good || y.d - x.d).map((r) => (
                    <Cell key={r.p.id} fill={!metric.t.better ? SKY : r.good > ch.swc ? GREEN : r.good < -ch.swc ? RED : GREY} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <p className="text-sm text-slate-400">Nessuna atleta con entrambi i valori.</p>}
          <Help>Ogni barra è la differenza di un'atleta tra i due test, nell'unità del test{metric.t.better === 'down' ? ' (qui un valore negativo è un miglioramento)' : ''}. La fascia grigia al centro è la soglia minima (SWC): una variazione che ci sta dentro è troppo piccola per distinguerla dall'errore di misura. Verde = migliorata davvero, rosso = peggiorata davvero, grigio = sostanzialmente stabile.</Help>
        </div>
      </div>

      {/* riassunto statistico */}
      <div className="card space-y-3">
        <div className="font-bold text-navy-900">Statistiche · {metric.label} ({metric.t.unit})</div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-center">
          <Kpi label={`Δ medio ${nameA}→${nameB}`} value={`${ch.meanD > 0 ? '+' : ''}${fmtVal(ch.meanD, Math.min(dec + 1, 2))}`} />
          <Kpi label="Effect size (d)" value={fmtVal(ch.es, 2)} hint={esLabel(ch.es)} />
          <Kpi label="Soglia minima (SWC)" value={`±${fmtVal(ch.swc, Math.min(dec + 1, 2))}`} hint="0,2 × DS iniziale" />
          <Kpi label="Migliorate" value={Number.isNaN(ch.improved) ? '–' : `${ch.improved}/${ch.n}`} />
          <Kpi label="Peggiorate" value={Number.isNaN(ch.worse) ? '–' : `${ch.worse}/${ch.n}`} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-400"><tr><th className="text-left font-normal">Sessione</th><th className="font-normal">n</th><th className="font-normal">Media</th><th className="font-normal">DS</th><th className="font-normal">CV %</th><th className="font-normal">Min</th><th className="font-normal">Max</th></tr></thead>
            <tbody>
              {st.map((x) => (
                <tr key={x.s.id} className="border-t border-slate-100 text-center">
                  <td className="py-1.5 text-left">{x.s.name} <span className="text-xs text-slate-400">{fmt(x.s.date, { day: 'numeric', month: 'short' })}</span></td>
                  <td>{x.n}</td><td className="font-bold text-navy-900">{fmtVal(x.mean, dec)}</td><td>{fmtVal(x.sd, dec)}</td><td>{fmtVal(x.cv, 1)}</td><td>{fmtVal(x.min, dec)}</td><td>{fmtVal(x.max, dec)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Help>[1, 2] <b>Δ medio</b>: di quanto è cambiata in media la squadra. <b>Effect size</b>: lo stesso cambiamento espresso in "deviazioni standard", così è confrontabile tra test diversi (sotto 0,2 trascurabile, 0,2-0,5 piccolo, 0,5-0,8 medio, oltre 0,8 grande). <b>SWC</b>: la variazione minima che consideriamo reale. <b>Migliorate/Peggiorate</b>: quante atlete hanno superato la SWC. Nella tabella: <b>DS</b> = quanto sono disperse le atlete attorno alla media; <b>CV%</b> = la DS in percentuale della media (sotto il 10% la squadra è omogenea).</Help>
      </div>

      <TeamOverview sessions={sessions} a={a} b={b} change={change} />

      <AsymTable athletes={athletes} sessions={sessions} b={b} results={results} />

      <Individual athletes={athletes} sessions={sessions} b={b} who={who} setWho={setWho} val={val} sessionStats={sessionStats} pool={pool} change={change} />

      <div className="card text-xs text-slate-500 leading-relaxed space-y-1">
        <div className="font-bold text-navy-900 text-sm">Riferimenti</div>
        <p>[1] Hopkins WG (2004). How to interpret changes in an athletic performance test. <i>Sportscience</i> 8: 1-7. Batterham AM, Hopkins WG (2006). Making meaningful inferences about magnitudes. <i>Int J Sports Physiol Perform</i> 1: 50-57. (SWC = 0,2 × DS tra atlete)</p>
        <p>[2] Cohen J (1988). <i>Statistical Power Analysis for the Behavioral Sciences</i>, 2ª ed. (effect size: 0,2 piccolo, 0,5 medio, 0,8 grande)</p>
        <p>[3] Hoch MC, McKeon PO (2011). Normative range of weight-bearing lunge test performance asymmetry in healthy adults. <i>Manual Therapy</i> 16(5): 516-519. (asimmetria 1-2 cm nei sani; errore di misura ~0,4-0,6 cm)</p>
        <p>[4] Challoumas D et al. (2017). The volleyball athlete's shoulder: biomechanical adaptations and injury associations. <i>Sports Biomechanics</i> 16(2): 220-237.</p>
        <p>[5] Back stretch: soglie di asimmetria (3 / 5 cm) = regola pratica interna, non validata. Per l'FMS shoulder mobility si usa un indice di simmetria &gt;10% sul punteggio: Uysal GE, Baydemir B (2026). <i>Scientific Reports</i>, doi 10.1038/s41598-026-35725-w.</p>
        <p>[6] Brzycki M (1993). Strength testing: predicting a one-rep max from reps-to-fatigue. <i>JOPERD</i> 64(1): 88-90. Helms ER et al. (2016). Application of the repetitions in reserve-based RPE scale for resistance training. <i>Strength Cond J</i> 38(4): 42-49. (1RM = carico × 36 / (37 − (rip + RIR)), RIR = 10 − RPE; affidabile fino a ~10 ripetizioni)</p>
        <p>Note di calcolo: elevazioni sempre con il reach del primo test; nei salti e nelle elevazioni sono escluse le libere; lo z-score è girato in modo che + sia sempre "meglio".</p>
      </div>
    </div>
  )
}

function Help({ children }: { children: React.ReactNode }) {
  return <div className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-slate-600 leading-relaxed"><b className="text-navy-900">Come leggerlo · </b>{children}</div>
}
function AsymTable({ athletes, sessions, b, results }: { athletes: Profile[]; sessions: TestSession[]; b: string; results: TestResult[] }) {
  const nameB = sessions.find((s) => s.id === b)?.name
  const rows = athletes.map((p) => {
    const rs = results.filter((r) => r.athlete_id === p.id && r.test_session_id === b)
    return { p, v: Object.keys(ASYM).map((c) => asymmetry(rs, c)) }
  }).filter((r) => r.v.some(Boolean))
  if (!rows.length) return null
  const count = (i: number, l: string) => rows.filter((r) => r.v[i]?.level === l).length
  return (
    <div className="card space-y-2">
      <div className="font-bold text-navy-900">Asimmetrie DX-SN · {nameB}</div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-400"><tr><th className="text-left font-normal">Atleta</th>{Object.values(ASYM).map((t) => <th key={t.label} className="font-normal" colSpan={3}>{t.label} (cm)</th>)}</tr>
            <tr>{[''].concat(...Object.keys(ASYM).map(() => ['DX', 'SN', 'Diff'])).map((h, i) => <th key={i} className="font-normal">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ p, v }) => (
              <tr key={p.id} className="border-t border-slate-100 text-center">
                <td className="py-1.5 text-left font-semibold text-navy-900">{displayName(p)}</td>
                {v.map((a, i) => a ? [
                  <td key={i + 'd'} className={a.worse === 'dx' && a.level !== 'ok' ? 'font-bold' : ''}>{fmtVal(a.dx, 1)}</td>,
                  <td key={i + 's'} className={a.worse === 'sn' && a.level !== 'ok' ? 'font-bold' : ''}>{fmtVal(a.sn, 1)}</td>,
                  <td key={i + 'x'}><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${asymClass(a.level)}`}>{fmtVal(a.d, 1)}</span></td>,
                ] : [<td key={i + 'a'}>–</td>, <td key={i + 'b'}>–</td>, <td key={i + 'c'}>–</td>])}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-600">
        {Object.values(ASYM).map((t, i) => <span key={t.label} className="mr-4">{t.label}: <b className="text-rose-600">{count(i, 'flag')}</b> da segnalare, <b className="text-amber-600">{count(i, 'warn')}</b> in attenzione</span>)}
      </p>
      <Help>Per ogni atleta la differenza assoluta tra destra e sinistra; in grassetto il lato più limitato (ankle: distanza minore dal muro; back stretch: pugni più distanti). <b>Ankle test</b>: nei soggetti sani la differenza tra i lati è di solito 1-2 cm e l'errore di misura è circa 0,5 cm, quindi giallo da 1,5 cm e rosso da 2 cm [3]. <b>Back stretch</b>: in letteratura non c'è una soglia validata in cm, quindi giallo da 3 e rosso da 5 cm sono una <b>regola pratica interna</b> [5]. Nelle pallavoliste un'asimmetria della spalla che attacca è <b>normale</b>: è un adattamento al gesto ripetuto (meno rotazione interna e un po' più di rotazione esterna dal lato dominante), e nella pallavolo non risulta legato a dolore o infortunio [4]. Il colore segnala, la valutazione resta del preparatore.</Help>
    </div>
  )
}

const esLabel = (es: number) => (Number.isNaN(es) ? '' : Math.abs(es) < 0.2 ? 'trascurabile' : Math.abs(es) < 0.5 ? 'piccolo' : Math.abs(es) < 0.8 ? 'medio' : 'grande')
function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <div className="rounded-xl bg-slate-50 p-2"><div className="text-[11px] text-slate-500">{label}</div><div className="text-lg font-extrabold text-navy-900">{value}</div>{hint && <div className="text-[10px] text-slate-400">{hint}</div>}</div>
}

type ChangeFn = (m: Metric) => { rows: { p: Profile; va: number; vb: number; d: number; pct: number; good: number }[]; swc: number; n: number; meanD: number; es: number; improved: number; worse: number }

/* tutti i test in una tabella: Δ medio, ES, migliorate */
function TeamOverview({ sessions, a, b, change }: { sessions: TestSession[]; a: string; b: string; change: ChangeFn }) {
  const nameA = sessions.find((s) => s.id === a)?.name, nameB = sessions.find((s) => s.id === b)?.name
  const rows = METRICS.filter((m) => m.t.better).map((m) => ({ m, c: change(m) })).filter((x) => x.c.n > 0)
  if (!rows.length) return null
  const data = rows.map(({ m, c }) => ({ name: m.label.replace('(Vertec)', '').replace('Lancio palla medica 3 kg', 'Palla medica'), es: +signed(m.t, c.es).toFixed(2) }))
  return (
    <div className="card space-y-2 min-w-0 overflow-hidden">
      <div className="font-bold text-navy-900">Squadra: tutti i test {nameA} → {nameB}</div>
      <div className="text-xs text-slate-400">effect size orientato (+ = miglioramento). Fascia grigia = trascurabile (±0,2)</div>
      <Help>Una barra per test, tutte sulla stessa scala, così vedi in un colpo d'occhio dove la squadra è migliorata di più. Le barre sono già "girate": verso destra = miglioramento anche per T-test e back stretch, dove un numero più basso è meglio. <b>Verde</b> = miglioramento non trascurabile (effect size oltre +0,2), <b>rosso</b> = peggioramento non trascurabile (oltre −0,2), <b>grigio</b> = cambiamento trascurabile. La lunghezza dice quanto: 0,5 è medio, 0,8 o più è grande.</Help>
      <ResponsiveContainer width="100%" height={rows.length * 26 + 30}>
        <BarChart layout="vertical" data={data} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRIDC} horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11 }} domain={[(min: number) => Math.min(-1, Math.floor(min)), (max: number) => Math.max(1, Math.ceil(max))]} />
          <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
          <Tooltip />
          <ReferenceArea x1={-0.2} x2={0.2} fill="#e2e8f0" fillOpacity={0.6} />
          <ReferenceLine x={0} stroke={NAVY} />
          <Bar dataKey="es" name="Effect size" isAnimationActive={false} radius={3}>
            {data.map((d, i) => <Cell key={i} fill={d.es > 0.2 ? GREEN : d.es < -0.2 ? RED : GREY} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-400"><tr><th className="text-left font-normal">Test</th><th className="font-normal">n</th><th className="font-normal">Δ medio</th><th className="font-normal">ES</th><th className="font-normal">Migliorate</th><th className="font-normal">Stabili</th><th className="font-normal">Peggiorate</th></tr></thead>
          <tbody>
            {rows.map(({ m, c }) => (
              <tr key={m.key} className="border-t border-slate-100 text-center">
                <td className="py-1.5 text-left">{m.label} <span className="text-xs text-slate-400">{m.t.unit}</span></td>
                <td>{c.n}</td><td className="font-semibold">{c.meanD > 0 ? '+' : ''}{fmtVal(c.meanD, Math.min(m.t.decimals + 1, 2))}</td><td>{fmtVal(signed(m.t, c.es), 2)}</td>
                <td className="text-emerald-600 font-semibold">{c.improved}</td><td className="text-slate-400">{c.n - c.improved - c.worse}</td><td className="text-rose-600 font-semibold">{c.worse}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* profilo individuale: z-score rispetto alla squadra + tabella variazioni */
function Individual({ athletes, sessions, b, who, setWho, val, sessionStats, pool, change }: {
  athletes: Profile[]; sessions: TestSession[]; b: string; who: string; setWho: (s: string) => void
  val: (p: Profile, s: string, m: Metric) => number | undefined
  sessionStats: (m: Metric) => { s: TestSession; n: number; mean: number; sd: number }[]
  pool: (m: Metric) => Profile[]
  change: ChangeFn
}) {
  const p = athletes.find((x) => x.id === who)
  const nameB = sessions.find((s) => s.id === b)?.name
  const zs = p ? METRICS.filter((m) => m.t.better && pool(m).includes(p)).map((m) => {
    const v = val(p, b, m); const st = sessionStats(m).find((x) => x.s.id === b)
    if (v === undefined || !st || !st.sd) return null
    return { name: m.label.replace('(Vertec)', '').replace('Lancio palla medica 3 kg', 'Palla medica'), z: +signed(m.t, (v - st.mean) / st.sd).toFixed(2) }
  }).filter((x): x is { name: string; z: number } => !!x) : []
  return (
    <div className="card space-y-3 min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1"><div className="font-bold text-navy-900">Profilo individuale</div><div className="text-xs text-slate-400">z-score al test {nameB} rispetto alla squadra (+ = meglio della media)</div></div>
        <select className="input !w-56" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Scegli un'atleta…</option>
          {athletes.map((x) => <option key={x.id} value={x.id}>{displayName(x)}</option>)}
        </select>
      </div>
      {p && (zs.length ? (
        <ResponsiveContainer width="100%" height={zs.length * 26 + 30}>
          <BarChart layout="vertical" data={zs} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={GRIDC} horizontal={false} />
            <XAxis type="number" domain={[-2.5, 2.5]} ticks={[-2, -1, 0, 1, 2]} tick={{ fontSize: 11 }} allowDataOverflow />
            <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
            <Tooltip />
            <ReferenceArea x1={-1} x2={1} fill="#f1f5f9" />
            <ReferenceLine x={0} stroke={NAVY} />
            <Bar dataKey="z" name="z-score" isAnimationActive={false} radius={3}>
              {zs.map((d, i) => <Cell key={i} fill={d.z >= 1 ? GREEN : d.z <= -1 ? RED : SKY} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : <p className="text-sm text-slate-400">Nessun valore al test {nameB}.</p>)}
      {p && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-400"><tr><th className="text-left font-normal">Test</th>{sessions.map((s) => <th key={s.id} className="font-normal">{s.name}</th>)}<th className="font-normal">Δ</th><th className="font-normal">Δ %</th><th className="font-normal">vs soglia</th></tr></thead>
            <tbody>
              {METRICS.map((m) => {
                const vals = sessions.map((s) => val(p, s.id, m))
                if (vals.every((v) => v === undefined)) return null
                const c = change(m).rows.find((r) => r.p.id === p.id)
                const swc = change(m).swc
                const verdict = !c || !m.t.better || Number.isNaN(swc) ? '' : c.good > swc ? '▲ migliorata' : c.good < -swc ? '▼ peggiorata' : '= stabile'
                return (
                  <tr key={m.key} className="border-t border-slate-100 text-center">
                    <td className="py-1.5 text-left">{m.label} <span className="text-xs text-slate-400">{m.t.unit}</span></td>
                    {vals.map((v, i) => <td key={i} className="font-semibold text-navy-900">{fmtVal(v ?? null, m.t.decimals)}</td>)}
                    <td>{c ? `${c.d > 0 ? '+' : ''}${fmtVal(c.d, m.t.decimals)}` : '–'}</td>
                    <td>{c ? `${c.pct > 0 ? '+' : ''}${fmtVal(c.pct, 1)}` : '–'}</td>
                    <td className={verdict.startsWith('▲') ? 'text-emerald-600' : verdict.startsWith('▼') ? 'text-rose-600' : 'text-slate-400'}>{verdict}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {!p && <p className="text-sm text-slate-400">Scegli un'atleta per vedere il suo profilo.</p>}
      <Help>Il grafico confronta l'atleta con le compagne allo stesso test. Lo <b>z-score</b> dice di quante deviazioni standard è sopra (+) o sotto (−) la media della squadra: 0 = nella media, +1 = chiaramente sopra, −1 = chiaramente sotto. È già girato in modo che destra = meglio. <b>Verde</b> = punto di forza (z ≥ +1), <b>rosso</b> = punto debole (z ≤ −1), <b>azzurro</b> = nella norma della squadra (fascia chiara). La tabella sotto invece confronta l'atleta con se stessa: Δ e Δ% tra i due test, e se la variazione supera la soglia minima.</Help>
    </div>
  )
}

