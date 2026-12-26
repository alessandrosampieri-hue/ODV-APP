import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmt, fromISO, today } from '../lib/dates'
import { useRole } from '../lib/auth'
import { displayName, useAthletes } from '../lib/useAthletes'

export interface Injury { id?: string; athlete_id: string; date_start: string; date_end: string | null; area: string; side: string | null; kind: string | null; context: string | null; notes: string | null }

export const AREAS = ['Caviglia', 'Ginocchio', 'Spalla', 'Schiena / lombare', 'Coscia', 'Polpaccio / tendine d\'Achille', 'Anca / inguine', 'Mano / dita', 'Gomito / polso', 'Testa / collo', 'Altro']
/** giorni di stop e gravità secondo il consensus Fuller et al. 2006 */
export const daysLost = (i: Injury) => Math.max(0, Math.round((fromISO(i.date_end ?? today()).getTime() - fromISO(i.date_start).getTime()) / 86400000))
export const severity = (d: number) => (d === 0 ? 'minima' : d <= 3 ? 'molto lieve' : d <= 7 ? 'lieve' : d <= 28 ? 'moderata' : 'grave')
const sevClass = (d: number) => (d <= 3 ? 'bg-slate-100 text-slate-600' : d <= 7 ? 'bg-amber-100 text-amber-700' : d <= 28 ? 'bg-orange-100 text-orange-700' : 'bg-rose-100 text-rose-700')

function Row({ i, name, onEdit }: { i: Injury; name?: string; onEdit?: () => void }) {
  const d = daysLost(i)
  return (
    <div className="p-3 flex flex-wrap items-center gap-2">
      <div className="flex-1 min-w-48">
        <div className="font-semibold text-navy-900">{name && <>{name} · </>}{i.area}{i.side ? ` ${i.side.toUpperCase()}` : ''}</div>
        <div className="text-xs text-slate-500">dal {fmt(i.date_start, { day: 'numeric', month: 'short' })}{i.date_end ? ` al ${fmt(i.date_end, { day: 'numeric', month: 'short' })}` : ' · in corso'}{i.kind ? ` · ${i.kind}` : ''}{i.context ? ` · in ${i.context}` : ''}{i.notes ? ` · ${i.notes}` : ''}</div>
      </div>
      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${sevClass(d)}`}>{d} gg · {severity(d)}</span>
      {!i.date_end && <span className="rounded-full px-2 py-0.5 text-xs font-bold bg-rosa text-white">ferma</span>}
      {onEdit && <button className="text-xs text-slate-400 hover:text-navy-900" onClick={onEdit}>modifica</button>}
    </div>
  )
}

/** registro di un'atleta (scheda atleta) */
export function InjuryLog({ athleteId }: { athleteId: string }) {
  const { canEdit } = useRole()
  const [list, setList] = useState<Injury[]>([])
  const [err, setErr] = useState('')
  const [edit, setEdit] = useState<Injury | null>(null)
  const load = () => supabase.from('injuries').select('*').eq('athlete_id', athleteId).order('date_start', { ascending: false })
    .then(({ data, error }) => { setErr(error ? 'Registro non disponibile: manca l\'aggiornamento 011 del database.' : ''); setList((data ?? []) as Injury[]) })
  useEffect(() => { load() }, [athleteId]) // eslint-disable-line react-hooks/exhaustive-deps
  const blank: Injury = { athlete_id: athleteId, date_start: today(), date_end: null, area: AREAS[0], side: '', kind: 'acuto', context: 'allenamento', notes: '' }
  const save = async () => {
    if (!edit) return
    const row = { ...edit, date_end: edit.date_end || null, notes: edit.notes || null }
    const { error } = edit.id ? await supabase.from('injuries').update(row).eq('id', edit.id) : await supabase.from('injuries').insert(row)
    if (error) setErr(error.message); else { setEdit(null); load() }
  }
  const del = async () => { if (edit?.id && confirm('Eliminare questo infortunio?')) { await supabase.from('injuries').delete().eq('id', edit.id); setEdit(null); load() } }
  const tot = list.reduce((s, i) => s + daysLost(i), 0)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-navy-900">Infortuni</h2>
        {canEdit && !edit && <button className="btn-ghost !py-1.5 text-sm" onClick={() => setEdit(blank)}>+ Registra</button>}
      </div>
      {err && <p className="text-xs text-amber-600">{err}</p>}
      {edit && (
        <div className="card grid gap-2 md:grid-cols-4 md:items-end">
          <div><label className="label">Inizio</label><input type="date" className="input" value={edit.date_start} onChange={(e) => setEdit({ ...edit, date_start: e.target.value })} /></div>
          <div><label className="label">Rientro (vuoto = ferma)</label><input type="date" className="input" value={edit.date_end ?? ''} onChange={(e) => setEdit({ ...edit, date_end: e.target.value || null })} /></div>
          <div><label className="label">Zona</label><select className="input" value={edit.area} onChange={(e) => setEdit({ ...edit, area: e.target.value })}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
          <div><label className="label">Lato</label><select className="input" value={edit.side ?? ''} onChange={(e) => setEdit({ ...edit, side: e.target.value })}><option value="">–</option><option value="dx">DX</option><option value="sn">SN</option></select></div>
          <div><label className="label">Tipo</label><select className="input" value={edit.kind ?? ''} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}><option value="acuto">Trauma acuto</option><option value="sovraccarico">Sovraccarico</option></select></div>
          <div><label className="label">Quando</label><select className="input" value={edit.context ?? ''} onChange={(e) => setEdit({ ...edit, context: e.target.value })}><option value="allenamento">Allenamento</option><option value="partita">Partita</option><option value="fuori">Fuori dalla pallavolo</option></select></div>
          <div className="md:col-span-2"><label className="label">Note</label><input className="input" placeholder="es. distorsione in ricezione" value={edit.notes ?? ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
          <div className="md:col-span-4 flex gap-2 items-center">
            <button className="btn-primary" onClick={save}>Salva</button><button className="btn-ghost" onClick={() => setEdit(null)}>Annulla</button>
            {edit.id && <button className="ml-auto text-xs text-slate-400 hover:text-rosa" onClick={del}>Elimina</button>}
          </div>
        </div>
      )}
      <div className="card !p-0 divide-y divide-slate-100">
        {list.map((i) => <Row key={i.id} i={i} onEdit={canEdit ? () => setEdit(i) : undefined} />)}
        {!list.length && <p className="p-4 text-sm text-slate-400 text-center">Nessun infortunio registrato.</p>}
      </div>
      {list.length > 0 && <p className="text-xs text-slate-400">Totale stagione: {list.length} infortuni · {tot} giorni di stop. Gravità per giorni di stop (Fuller et al. 2006): 0 minima, 1-3 molto lieve, 4-7 lieve, 8-28 moderata, oltre 28 grave.</p>}
    </div>
  )
}

/** riepilogo squadra: infortuni in corso (dashboard) */
export function ActiveInjuries() {
  const { athletes } = useAthletes()
  const [list, setList] = useState<Injury[]>([])
  useEffect(() => { supabase.from('injuries').select('*').is('date_end', null).then(({ data }) => setList((data ?? []) as Injury[])) }, [])
  if (!list.length) return null
  return (
    <div className="card !p-0">
      <div className="px-3 pt-3 font-bold text-navy-900">🩹 Infortunate al momento ({list.length})</div>
      <div className="divide-y divide-slate-100">
        {list.map((i) => { const a = athletes.find((x) => x.id === i.athlete_id); return a ? <Link key={i.id} to={`/atlete/${a.id}`} className="block"><Row i={i} name={displayName(a)} /></Link> : null })}
      </div>
    </div>
  )
}
