import { useEffect, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'
import { fmt } from '../lib/dates'
import { ASYM, TESTS, asymClass, asymmetry, fmtVal, sideLabel, valueFor, type TestDef, type TestResult, type TestSession } from '../lib/tests'

type Team = { test_session_id: string; test_code: string; side: string; avg_value: number; n: number }
const HIDDEN = new Set(['height_shoes_cm', 'weight_shoes_kg', 'squat_load_kg', 'squat_reps', 'squat_rpe'])
/** per le atlete: solo il valore del primo test, senza variazioni */
const FIXED = new Set(['height_cm', 'reach1_cm', 'reach2_cm'])
/** test mostrati raggruppati in tabella invece che in card singole */
const GROUPS: { title: string; sub: string; codes: string[] }[] = [
  { title: 'Misure corporee', sub: 'senza scarpe', codes: ['height_cm', 'weight_kg', 'bmi'] },
  { title: 'Reach', sub: 'con scarpe', codes: ['reach1_cm', 'reach2_cm'] },
]
const REACH = new Set(['reach1_cm', 'reach2_cm'])
const GROUPED = new Set(GROUPS.flatMap((g) => g.codes))
const SHORT: Record<string, string> = { height_cm: 'Statura', weight_kg: 'Peso', bmi: 'BMI', reach1_cm: 'Reach 1 mano', reach2_cm: 'Reach 2 mani' }

export default function TestsView({ athleteId, full = false }: { athleteId: string; full?: boolean }) {
  const [sessions, setSessions] = useState<TestSession[]>([])
  const [mine, setMine] = useState<TestResult[]>([])
  const [team, setTeam] = useState<Team[]>([])
  const [teamErr, setTeamErr] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const [s, r, t] = await Promise.all([
        supabase.from('test_sessions').select('*').order('date'),
        supabase.from('test_results').select('*').eq('athlete_id', athleteId),
        supabase.rpc('team_test_summary'),
      ])
      setSessions((s.data ?? []) as TestSession[])
      setMine((r.data ?? []) as TestResult[])
      setTeam((t.data ?? []) as Team[]); setTeamErr(!!t.error)
      setLoading(false)
    })()
  }, [athleteId])

  if (loading) return <p className="text-sm text-slate-400">Caricamento…</p>
  const done = sessions.filter((s) => mine.some((r) => r.test_session_id === s.id))
  if (!done.length) return <div className="card text-sm text-slate-500">Ancora nessun test registrato.</div>

  const firstWith = (code: string) => {
    for (const s of done) { const v = valueFor(mine.filter((r) => r.test_session_id === s.id), code, ''); if (v !== null) return v }
    return null
  }
  const baseReach = { r1: firstWith('reach1_cm'), r2: firstWith('reach2_cm') }
  const rowsFor = (t: TestDef, side: string) => done.map((s) => {
    const own = valueFor(mine.filter((r) => r.test_session_id === s.id), t.code, side, baseReach)
    const tm = team.find((x) => x.test_session_id === s.id && x.test_code === t.code && x.side === side)
    return { s, own, team: tm ? Number(tm.avg_value) : null }
  })

  return (
    <div className="space-y-3">
      {teamErr && <p className="text-xs text-amber-600">Media squadra non disponibile (manca l'aggiornamento 005 del database).</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {GROUPS.map((g) => {
          const defs = g.codes.map((c) => TESTS.find((t) => t.code === c)!)
          const data = defs.map((t) => ({ t, rows: rowsFor(t, ''), fixed: (!full && FIXED.has(t.code)) || REACH.has(t.code) }))
          // colonne: sessioni in cui almeno un valore visibile esiste
          const cols = done.filter((s) => data.some((d) => {
            const r = d.rows.find((x) => x.s.id === s.id)!
            if (r.own === null) return false
            return !d.fixed || d.rows.find((x) => x.own !== null)!.s.id === s.id
          }))
          if (!cols.length) return null
          return (
            <div key={g.title} className="card space-y-2">
              <div>
                <div className="font-bold text-navy-900">{g.title}</div>
                <div className="text-xs text-slate-400">{g.sub} · in grigio la media squadra</div>
              </div>
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-slate-400">
                  <th className="text-left font-normal"></th>
                  {cols.map((s) => <th key={s.id} className="text-right font-normal">{s.name} <span className="text-slate-300">{fmt(s.date, { day: 'numeric', month: 'short' })}</span></th>)}
                </tr></thead>
                <tbody>
                  {data.map(({ t, rows, fixed }) => {
                    const firstId = rows.find((x) => x.own !== null)?.s.id
                    if (!firstId) return null
                    return (
                      <tr key={t.code} className="border-t border-slate-100">
                        <td className="py-1.5">{SHORT[t.code]} <span className="text-xs text-slate-400">{t.unit}</span></td>
                        {cols.map((s) => {
                          const r = rows.find((x) => x.s.id === s.id)!
                          const show = !fixed || s.id === firstId
                          return (
                            <td key={s.id} className="py-1.5 text-right">
                              <div className="font-bold text-navy-900">{show ? fmtVal(r.own, t.decimals) : ''}</div>
                              {show && r.team !== null && <div className="text-xs text-slate-400">{fmtVal(r.team, t.decimals)}</div>}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        })}
        {full && (
          <div className="card space-y-2">
            <div><div className="font-bold text-navy-900">Asimmetrie DX-SN</div><div className="text-xs text-slate-400">differenza assoluta tra i lati, cm</div></div>
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-slate-400"><th className="text-left font-normal"></th>{done.map((s) => <th key={s.id} className="text-right font-normal">{s.name}</th>)}</tr></thead>
              <tbody>
                {Object.entries(ASYM).map(([code, th]) => (
                  <tr key={code} className="border-t border-slate-100">
                    <td className="py-1.5">{th.label}</td>
                    {done.map((s) => {
                      const a = asymmetry(mine.filter((r) => r.test_session_id === s.id), code)
                      return <td key={s.id} className="py-1.5 text-right">{a ? <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${asymClass(a.level)}`}>{fmtVal(a.d, 1)}{a.worse ? ` · ${sideLabel(a.worse)}↓` : ''}</span> : '–'}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-400">Verde ok, giallo attenzione, rosso da segnalare. Ankle: giallo da 1,5 cm, rosso da 2 cm. Back stretch: giallo da 3 cm, rosso da 5 cm (regola pratica interna). "DX↓" = lato più limitato. Nelle pallavoliste un'asimmetria della spalla che attacca è normale (adattamento al gesto). Riferimenti in Test → Analisi.</p>
          </div>
        )}
        {TESTS.filter((t) => !HIDDEN.has(t.code) && !GROUPED.has(t.code)).flatMap((t) => t.sides.map((side) => {
          const all = rowsFor(t, side)
          const fixed = (!full && FIXED.has(t.code)) || REACH.has(t.code)
          const rows = fixed ? all.filter((r) => r.own !== null).slice(0, 1) : all
          if (!rows.some((r) => r.own !== null)) return null
          const withVal = rows.filter((r) => r.own !== null)
          const first = withVal[0], last = withVal[withVal.length - 1]
          const delta = !fixed && withVal.length > 1 ? last.own! - first.own! : null
          const good = delta === null || t.better === null || Math.abs(delta) < 1e-9 ? null : (t.better === 'up') === delta > 0
          return (
            <div key={t.code + side} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-navy-900">{t.label} {sideLabel(side)}</div>
                  <div className="text-xs text-slate-400">{t.unit}{t.hint ? ` · ${t.hint}` : ''}{fixed ? ' · valore di riferimento' : ''}</div>
                </div>
                {delta !== null && (
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${good === null ? 'bg-slate-100 text-slate-600' : good ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {delta > 0 ? '+' : ''}{fmtVal(delta, t.decimals)} {t.unit}
                  </span>
                )}
              </div>
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-slate-400"><th className="text-left font-normal">Test</th><th className="text-right font-normal">Tu</th><th className="text-right font-normal">Media squadra</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.s.id} className="border-t border-slate-100">
                      <td className="py-1">{r.s.name} <span className="text-xs text-slate-400">{fmt(r.s.date, { day: 'numeric', month: 'short' })}</span></td>
                      <td className="py-1 text-right font-bold text-navy-900">{fmtVal(r.own, t.decimals)}</td>
                      <td className="py-1 text-right text-slate-500">{fmtVal(r.team, t.decimals)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {withVal.length > 2 && (
                <div className="h-28 min-w-0">
                  <ResponsiveContainer>
                    <LineChart data={rows.map((r) => ({ n: r.s.name, tu: r.own, media: r.team }))} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#eef2f7" vertical={false} />
                      <XAxis dataKey="n" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} reversed={t.better === 'down'} />
                      <Tooltip />
                      <Line dataKey="tu" name="Tu" stroke="#ec4f93" strokeWidth={2.5} isAnimationActive={false} connectNulls />
                      <Line dataKey="media" name="Media squadra" stroke="#64748b" strokeDasharray="4 4" isAnimationActive={false} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )
        }))}
      </div>
      <p className="text-xs text-slate-400">Verde = miglioramento, rosso = peggioramento rispetto al primo test. Statura e reach sono quelli del primo test. Per il peso non c'è un "meglio". Con più prove conta la migliore. L'elevazione usa sempre il reach del primo test. Nella media dei salti non ci sono i liberi.</p>
    </div>
  )
}
