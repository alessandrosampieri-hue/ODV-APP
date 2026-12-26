import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { dayPlan, fmtLong } from '../lib/dates'
import { CR10 } from '../lib/metrics'
import type { SessionLog } from '../lib/types'

function RpePicker({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const color = (v: number) => (v <= 2 ? 'bg-sky-100 text-sky-800' : v <= 4 ? 'bg-sky-300 text-navy-900' : v <= 6 ? 'bg-sky-brand text-white' : v <= 8 ? 'bg-rosa/80 text-white' : 'bg-rosa text-white')
  return (
    <div>
      <div className="grid grid-cols-11 gap-1 sm:gap-1.5">
        {CR10.map((c) => (
          <button type="button" key={c.v} onClick={() => onChange(c.v)}
            className={`h-9 rounded-lg text-sm font-bold transition ${value === c.v ? color(c.v) + ' ring-2 ring-offset-1 ring-navy-900 scale-105' : 'bg-slate-100 text-slate-500'}`}>
            {c.v}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-sm h-5 text-navy-900 font-medium">{value !== null ? CR10[value].label : ' '}</p>
    </div>
  )
}

const BORG: Record<number, string> = { 6: 'Nessuno sforzo', 7: 'Estremamente leggero', 9: 'Molto leggero', 11: 'Leggero', 13: 'Un po\' duro', 15: 'Duro', 17: 'Molto duro', 19: 'Estremamente duro', 20: 'Massimo sforzo' }

function BorgPicker({ value, onChange }: { value: number | null | undefined; onChange: (v: number | null) => void }) {
  const vals = Array.from({ length: 15 }, (_, i) => i + 6)
  const label = (v: number) => { for (let k = v; k >= 6; k--) if (BORG[k]) return BORG[k]; return '' }
  return (
    <div>
      <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-0.5 sm:gap-1">
        {vals.map((v) => (
          <button type="button" key={v} onClick={() => onChange(value === v ? null : v)}
            className={`h-8 rounded-md text-xs font-bold transition ${value === v ? 'bg-navy-900 text-white ring-2 ring-offset-1 ring-navy-900' : 'bg-slate-100 text-slate-500'}`}>{v}</button>
        ))}
      </div>
      <p className="mt-1 text-xs h-4 text-navy-900">{value ? label(value) : ' '}</p>
    </div>
  )
}

export default function SessionForm({ athleteId, date, enteredBy, onSaved, compact = false }:
  { athleteId: string; date: string; enteredBy: string; onSaved?: () => void; compact?: boolean }) {
  const plan = dayPlan(date)
  const empty: SessionLog = { athlete_id: athleteId, date, rpe_weights: null, duration_weights: plan.defaultWeights ?? null, rpe_total: null, duration_total: null, absent: false, notes: '' }
  const [log, setLog] = useState<SessionLog>(empty)
  const [existing, setExisting] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [err, setErr] = useState('')

  useEffect(() => {
    setStatus('idle')
    supabase.from('session_logs').select('*').eq('athlete_id', athleteId).eq('date', date).maybeSingle()
      .then(({ data }) => { setLog(data ? (data as SessionLog) : { ...empty }); setExisting(!!data) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athleteId, date])

  const set = <K extends keyof SessionLog>(k: K, v: SessionLog[K]) => { setLog((l) => ({ ...l, [k]: v })); setStatus('idle') }

  const save = async () => {
    if (!log.absent) {
      if (plan.weights && log.rpe_weights !== null && !log.duration_weights) { setErr('Inserisci la durata della parte pesi'); setStatus('error'); return }
      if (log.rpe_total !== null && !log.duration_total) { setErr('Inserisci la durata della seduta totale'); setStatus('error'); return }
      if (log.rpe_total === null && log.rpe_weights === null) { setErr('Inserisci almeno un RPE'); setStatus('error'); return }
    }
    setStatus('saving')
    const row = { ...log, athlete_id: athleteId, date, entered_by: enteredBy, updated_at: new Date().toISOString() }
    delete (row as { id?: string }).id
    if (row.rpe_borg == null) delete row.rpe_borg
    const { error } = await supabase.from('session_logs').upsert(row, { onConflict: 'athlete_id,date' })
    if (error) { setErr(error.message); setStatus('error'); return }
    setStatus('saved'); setExisting(true); onSaved?.()
  }

  const loadW = (log.rpe_weights ?? 0) * (log.duration_weights ?? 0)
  const loadT = (log.rpe_total ?? 0) * (log.duration_total ?? 0)

  return (
    <div className={compact ? 'space-y-4' : 'card space-y-5'}>
      {!compact && (
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-bold text-lg text-navy-900">Seduta di {fmtLong(date)}</h2>
            <p className="text-sm text-slate-500">Compila circa 30 minuti dopo la fine. Domanda: <i>quanto è stata intensa la seduta?</i></p>
          </div>
          {existing && <span className="chip bg-sky-soft text-sky-brand">salvata</span>}
        </div>
      )}

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={log.absent} onChange={(e) => set('absent', e.target.checked)} className="w-4 h-4 accent-rosa" />
        Non ero presente (assenza o infortunio)
      </label>

      {!log.absent && (
        <>
          {plan.weights && (
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-navy-900">🏋️ Parte pesi</h3>
                {loadW > 0 && <span className="text-xs text-slate-500">{loadW} UA</span>}
              </div>
              <RpePicker value={log.rpe_weights} onChange={(v) => set('rpe_weights', v)} />
              <div className="flex items-center gap-2">
                <input className="input w-24" type="number" inputMode="numeric" min={0} max={300}
                  value={log.duration_weights ?? ''} onChange={(e) => set('duration_weights', e.target.value ? +e.target.value : null)} />
                <span className="text-sm text-slate-500">minuti</span>
              </div>
            </section>
          )}
          {plan.total && (
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-navy-900">🏐 Seduta totale</h3>
                {loadT > 0 && <span className="text-xs text-slate-500">{loadT} UA</span>}
              </div>
              <RpePicker value={log.rpe_total} onChange={(v) => set('rpe_total', v)} />
              <div className="flex items-center gap-2">
                <input className="input w-24" type="number" inputMode="numeric" min={0} max={400}
                  value={log.duration_total ?? ''} onChange={(e) => set('duration_total', e.target.value ? +e.target.value : null)} />
                <span className="text-sm text-slate-500">minuti totali</span>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2 space-y-1.5">
                <div className="text-sm text-slate-600">Stessa seduta su <b>scala Borg 6-20</b> <span className="text-slate-400">(facoltativa)</span></div>
                <BorgPicker value={log.rpe_borg} onChange={(v) => set('rpe_borg', v)} />
              </div>
            </section>
          )}
        </>
      )}

      <div>
        <label className="label">Note (dolori, fastidi…)</label>
        <textarea className="input min-h-16" value={log.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
      </div>

      <div className="flex items-center gap-3">
        <button onClick={save} className="btn-accent flex-1" disabled={status === 'saving'}>
          {status === 'saving' ? 'Salvataggio…' : existing ? 'Aggiorna' : 'Salva'}
        </button>
        {status === 'saved' && <span className="text-sm text-emerald-600 font-medium">✓ Salvato</span>}
      </div>
      {status === 'error' && <p className="text-sm text-rosa">{err}</p>}
    </div>
  )
}
