import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fmt, today, weekdayName } from '../../lib/dates'
import type { Match } from '../../lib/types'

export default function AdminMatches() {
  const [list, setList] = useState<Match[]>([])
  const [f, setF] = useState({ date: today(), opponent: '', home: true })
  const load = () => supabase.from('matches').select('*').order('date').then(({ data }) => setList((data ?? []) as Match[]))
  useEffect(() => { load() }, [])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    await supabase.from('matches').insert({ ...f, notes: null })
    setF({ ...f, opponent: '' }); load()
  }
  const del = async (id: string) => { await supabase.from('matches').delete().eq('id', id); load() }
  const t = today()

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy-900">Calendario partite</h1>
      <p className="text-sm text-slate-500">Le partite servono come riferimento nei grafici: non entrano nel calcolo del carico.</p>
      <form onSubmit={add} className="card grid gap-3 md:grid-cols-4 md:items-end">
        <div><label className="label">Data</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="label">Avversaria</label><input className="input" required value={f.opponent} onChange={(e) => setF({ ...f, opponent: e.target.value })} /></div>
        <div><label className="label">Dove</label>
          <select className="input" value={f.home ? 'c' : 't'} onChange={(e) => setF({ ...f, home: e.target.value === 'c' })}>
            <option value="c">In casa</option><option value="t">In trasferta</option></select></div>
        <button className="btn-accent">+ Aggiungi</button>
      </form>
      <div className="card !p-0 divide-y divide-slate-100">
        {list.map((m) => (
          <div key={m.id} className={`p-3 flex items-center gap-3 ${m.date < t ? 'opacity-50' : ''}`}>
            <div className="w-20 text-sm"><div className="font-semibold capitalize">{weekdayName(m.date).slice(0, 3)}</div><div className="text-slate-500">{fmt(m.date)}</div></div>
            <div className="flex-1 font-medium">{m.home ? 'vs' : '@'} {m.opponent}</div>
            <button className="text-xs text-slate-400 hover:text-rosa" onClick={() => del(m.id!)}>elimina</button>
          </div>
        ))}
        {!list.length && <p className="p-6 text-center text-slate-400">Nessuna partita inserita.</p>}
      </div>
    </div>
  )
}
