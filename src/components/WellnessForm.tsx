import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { WELLNESS_ITEMS } from '../lib/metrics'
import type { Wellness } from '../lib/types'
import { fmt } from '../lib/dates'

export default function WellnessForm({ athleteId, date, enteredBy, onSaved, compact = false }:
  { athleteId: string; date: string; enteredBy: string; onSaved?: () => void; compact?: boolean }) {
  const blank = { fatigue: 3, sleep: 3, soreness: 3, stress: 3, mood: 3 }
  const [vals, setVals] = useState<Record<string, number>>(blank)
  const [existing, setExisting] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  useEffect(() => {
    setStatus('idle')
    supabase.from('wellness').select('*').eq('athlete_id', athleteId).eq('date', date).maybeSingle()
      .then(({ data }) => {
        const w = data as Wellness | null
        setExisting(!!w)
        setVals(w ? { fatigue: w.fatigue, sleep: w.sleep, soreness: w.soreness, stress: w.stress, mood: w.mood } : blank)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athleteId, date])

  const save = async () => {
    setStatus('saving')
    const { error } = await supabase.from('wellness').upsert(
      { athlete_id: athleteId, date, ...vals, entered_by: enteredBy, updated_at: new Date().toISOString() },
      { onConflict: 'athlete_id,date' })
    if (error) { setStatus('error'); return }
    setStatus('saved'); setExisting(true); onSaved?.()
  }

  return (
    <div className={compact ? 'space-y-4' : 'card space-y-4 bg-gradient-to-br from-white to-rosa-soft/60'}>
      {!compact && (
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-bold text-lg text-navy-900">Come stai? <span className="text-slate-400 font-normal text-sm">settimana del {fmt(date)}</span></h2>
            <p className="text-sm text-slate-500">5 domande, 20 secondi. 5 = condizione migliore.</p>
          </div>
          {existing && <span className="chip bg-sky-soft text-sky-brand">fatto</span>}
        </div>
      )}
      {WELLNESS_ITEMS.map((it) => (
        <div key={it.key}>
          <div className="flex justify-between items-baseline">
            <span className="font-medium text-navy-900">{it.emoji} {it.label}</span>
            <span className="text-lg font-bold text-rosa">{vals[it.key]}</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5 mt-1">
            {[1, 2, 3, 4, 5].map((v) => (
              <button key={v} type="button" onClick={() => { setVals({ ...vals, [it.key]: v }); setStatus('idle') }}
                className={`py-2 rounded-lg font-semibold text-sm transition ${vals[it.key] === v ? 'bg-navy-900 text-white' : 'bg-white ring-1 ring-slate-200 text-slate-500'}`}>{v}</button>
            ))}
          </div>
          <div className="flex justify-between text-[11px] text-slate-400 mt-0.5"><span>{it.low}</span><span>{it.high}</span></div>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <button onClick={save} className="btn-primary flex-1" disabled={status === 'saving'}>{existing ? 'Aggiorna' : 'Invia'}</button>
        {status === 'saved' && <span className="text-sm text-emerald-600 font-medium">✓ Salvato</span>}
        {status === 'error' && <span className="text-sm text-rosa">Errore nel salvataggio</span>}
      </div>
    </div>
  )
}
