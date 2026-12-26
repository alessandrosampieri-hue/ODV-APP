import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { addDays, fmt, today } from '../lib/dates'
import type { Block, BlockSession, Profile } from '../lib/types'
import { displayName } from '../lib/useAthletes'

interface Alert { block: Block; end: string; days: number; who: Profile[] }

/** Avvisa l'admin quando una scheda finisce entro 7 giorni: va preparata la successiva. */
export default function BlockAlerts() {
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [without, setWithout] = useState<Profile[]>([])
  useEffect(() => {
    (async () => {
      const t = today()
      const [{ data: bs }, { data: ss }, { data: as }, { data: ps }] = await Promise.all([
        supabase.from('blocks').select('*'), supabase.from('block_sessions').select('block_id,dates'),
        supabase.from('block_assignments').select('*'), supabase.from('profiles').select('*').eq('role', 'athlete').eq('active', true),
      ])
      const sess = (ss ?? []) as Pick<BlockSession, 'block_id' | 'dates'>[]
      const athletes = (ps ?? []) as Profile[]
      const range = (id: string) => { const d = sess.filter((s) => s.block_id === id).flatMap((s) => s.dates ?? []).sort(); return d.length ? [d[0], d[d.length - 1]] : null }
      const asg = (as ?? []) as { block_id: string; athlete_id: string }[]
      const out: Alert[] = []
      const covered = new Set<string>() // atlete con una scheda che va oltre i 7 giorni
      for (const b of (bs ?? []) as Block[]) {
        const r = range(b.id); if (!r) continue
        const who = athletes.filter((a) => asg.some((x) => x.block_id === b.id && x.athlete_id === a.id))
        if (r[1] > addDays(t, 7)) who.forEach((a) => covered.add(a.id))
        if (r[1] >= t && r[1] <= addDays(t, 7)) out.push({ block: b, end: r[1], days: Math.round((new Date(r[1]).getTime() - new Date(t).getTime()) / 86400000), who })
      }
      // togli dall'avviso chi ha già una scheda successiva
      for (const a of out) a.who = a.who.filter((p) => !covered.has(p.id))
      setAlerts(out.filter((a) => a.who.length).sort((x, y) => x.end.localeCompare(y.end)))
      const withAny = new Set(asg.filter((x) => { const r = range(x.block_id); return r && r[1] >= t }).map((x) => x.athlete_id))
      setWithout(athletes.filter((a) => !withAny.has(a.id)))
    })()
  }, [])
  if (!alerts.length && !without.length) return null
  return (
    <div className="space-y-2">
      {alerts.map((a) => (
        <Link key={a.block.id} to={`/schede/${a.block.id}`} className="card flex gap-3 items-start ring-2 ring-amber-300 bg-amber-50">
          <div className="text-2xl">⏰</div>
          <div className="flex-1">
            <div className="font-bold text-navy-900">Prepara la prossima scheda</div>
            <div className="text-sm text-slate-600">"{a.block.name}" finisce {a.days === 0 ? 'oggi' : a.days === 1 ? 'domani' : `tra ${a.days} giorni`} ({fmt(a.end, { weekday: 'short', day: 'numeric', month: 'short' })}).</div>
            <div className="text-sm text-slate-600">Per: <b>{a.who.map(displayName).join(', ')}</b></div>
          </div>
        </Link>
      ))}
      {without.length > 0 && (
        <div className="card text-sm text-slate-600">
          <b className="text-navy-900">Senza una scheda in corso o futura:</b> {without.map(displayName).join(', ')}
        </div>
      )}
    </div>
  )
}
