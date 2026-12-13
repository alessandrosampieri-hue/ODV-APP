import { useState } from 'react'
import { Link } from 'react-router-dom'
import { callAdmin, supabase } from '../../lib/supabase'
import { POSITIONS, type Position, type Profile } from '../../lib/types'
import { displayName, useAthletes } from '../../lib/useAthletes'

export default function AdminAthletes() {
  const { athletes, reload } = useAthletes(true)
  const [form, setForm] = useState({ full_name: '', username: '', position: '' as Position | '', code: '' })
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const suggestUser = (name: string) => {
    const [first, ...rest] = name.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/)
    return first ? `${first}${rest.length ? '.' + rest[rest.length - 1][0] : ''}` : ''
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      const r = await callAdmin<{ username: string; code: string }>({ action: 'create', ...form })
      setMsg({ kind: 'ok', text: `Creata! Nome utente: ${r.username} · Codice: ${r.code}` })
      setForm({ full_name: '', username: '', position: '', code: '' }); reload()
    } catch (err) { setMsg({ kind: 'err', text: (err as Error).message }) }
    setBusy(false)
  }

  const reset = async (p: Profile) => {
    try {
      const r = await callAdmin<{ code: string }>({ action: 'reset_code', id: p.id })
      setMsg({ kind: 'ok', text: `Nuovo codice per ${displayName(p)} (${p.username}): ${r.code}` })
    } catch (err) { setMsg({ kind: 'err', text: (err as Error).message }) }
  }
  const toggle = async (p: Profile) => {
    try { await callAdmin({ action: 'set_active', id: p.id, active: !p.active }); reload() }
    catch (err) { setMsg({ kind: 'err', text: (err as Error).message }) }
  }
  const setPosition = async (p: Profile, position: string) => {
    await supabase.from('profiles').update({ position: position || null }).eq('id', p.id); reload()
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy-900">Atlete</h1>

      {msg && <div className={`card ${msg.kind === 'ok' ? 'bg-emerald-50 ring-emerald-200 text-emerald-800' : 'bg-rosa-soft ring-rosa/30 text-rosa'} font-medium`}>
        {msg.text}{msg.kind === 'ok' && <div className="text-xs font-normal mt-1">Annota il codice ora: per sicurezza non viene più mostrato.</div>}
      </div>}

      <form onSubmit={create} className="card grid gap-3 md:grid-cols-5 md:items-end">
        <div className="md:col-span-2">
          <label className="label">Nome e cognome</label>
          <input className="input" value={form.full_name} required
            onChange={(e) => setForm({ ...form, full_name: e.target.value, username: form.username && form.username !== suggestUser(form.full_name) ? form.username : suggestUser(e.target.value) })} />
        </div>
        <div>
          <label className="label">Nome utente</label>
          <input className="input" value={form.username} required onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </div>
        <div>
          <label className="label">Ruolo</label>
          <select className="input" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value as Position })}>
            <option value="">–</option>{POSITIONS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <button className="btn-accent" disabled={busy}>{busy ? '…' : '+ Aggiungi'}</button>
        <p className="md:col-span-5 text-xs text-slate-400">Il codice di 6 cifre viene generato in automatico.</p>
      </form>

      <div className="card !p-0 divide-y divide-slate-100">
        {athletes.map((p) => (
          <div key={p.id} className={`p-3 flex flex-wrap items-center gap-3 ${p.active ? '' : 'opacity-50'}`}>
            <div className="flex-1 min-w-40">
              <Link to={`/atlete/${p.id}`} className="font-semibold text-navy-900">{displayName(p)}</Link>
              <div className="text-xs text-slate-400">@{p.username}{!p.active && ' · disattivata'}</div>
            </div>
            <select className="input !w-40 !py-1.5 text-sm" value={p.position ?? ''} onChange={(e) => setPosition(p, e.target.value)}>
              <option value="">ruolo –</option>{POSITIONS.map((x) => <option key={x}>{x}</option>)}
            </select>
            <button className="btn-ghost !py-1.5 text-sm" onClick={() => reset(p)}>Nuovo codice</button>
            <button className="btn-ghost !py-1.5 text-sm" onClick={() => toggle(p)}>{p.active ? 'Disattiva' : 'Riattiva'}</button>
          </div>
        ))}
        {!athletes.length && <p className="p-6 text-center text-slate-400">Ancora nessuna atleta.</p>}
      </div>
    </div>
  )
}
