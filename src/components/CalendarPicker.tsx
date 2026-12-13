import { useState } from 'react'
import { addDays, fmt, fromISO, mondayOf, toISO, today } from '../lib/dates'

/** Calendario mensile con selezione multipla di date */
export default function CalendarPicker({ value, onChange, marks = {} }:
  { value: string[]; onChange: (dates: string[]) => void; marks?: Record<string, string> }) {
  const first = value.length ? [...value].sort()[0] : today()
  const [month, setMonth] = useState(() => { const d = fromISO(first); return toISO(new Date(d.getFullYear(), d.getMonth(), 1)) })
  const m = fromISO(month)
  const start = mondayOf(month)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const shift = (n: number) => setMonth(toISO(new Date(m.getFullYear(), m.getMonth() + n, 1)))
  const set = new Set(value)
  const toggle = (d: string) => { const s = new Set(set); if (s.has(d)) s.delete(d); else s.add(d); onChange([...s].sort()) }
  const t = today()

  return (
    <div className="select-none">
      <div className="flex items-center justify-between mb-2">
        <button type="button" className="btn-ghost !px-3 !py-1" onClick={() => shift(-1)}>‹</button>
        <span className="font-semibold capitalize text-navy-900">{m.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</span>
        <button type="button" className="btn-ghost !px-3 !py-1" onClick={() => shift(1)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400 mb-1">
        {['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d, i) => <div key={i}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const inMonth = fromISO(d).getMonth() === m.getMonth()
          const on = set.has(d)
          return (
            <button type="button" key={d} onClick={() => toggle(d)} title={marks[d]}
              className={`relative h-9 rounded-lg text-sm transition ${on ? 'bg-rosa text-white font-bold shadow' : inMonth ? 'bg-white ring-1 ring-slate-200 text-slate-700' : 'text-slate-300'} ${d === t && !on ? 'ring-2 ring-sky-brand' : ''}`}>
              {fromISO(d).getDate()}
              {marks[d] && <span className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${on ? 'bg-white' : 'bg-navy-900'}`} />}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-1.5 mt-2">
        {[...value].sort().map((d) => (
          <span key={d} className="chip bg-rosa-soft text-rosa">{fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}
            <button type="button" className="ml-1" onClick={() => toggle(d)}>×</button></span>
        ))}
        {!value.length && <span className="text-xs text-slate-400">Tocca i giorni in cui va fatta questa seduta. Il puntino indica una partita.</span>}
      </div>
    </div>
  )
}
