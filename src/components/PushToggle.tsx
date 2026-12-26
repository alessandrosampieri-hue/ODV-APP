import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const b64ToBytes = (s: string) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)) }
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

/** Attiva i promemoria del lunedì su questo telefono */
export default function PushToggle({ userId }: { userId: string }) {
  const [state, setState] = useState<'loading' | 'unsupported' | 'ios-install' | 'off' | 'on' | 'denied'>('loading')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { setState(isIOS() && !standalone() ? 'ios-install' : 'unsupported'); return }
      if (Notification.permission === 'denied') { setState('denied'); return }
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = await reg?.pushManager.getSubscription()
      setState(sub ? 'on' : 'off')
    })()
  }, [])

  const enable = async () => {
    setMsg('')
    try {
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') { setState(perm === 'denied' ? 'denied' : 'off'); return }
      const reg = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const { data, error } = await supabase.functions.invoke('notify', { body: { action: 'public_key' } })
      if (error || !data?.key) throw new Error('Servizio notifiche non ancora attivo (funzione "notify").')
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(data.key) })
      const j = sub.toJSON()
      const { error: e2 } = await supabase.from('push_subscriptions').upsert({ user_id: userId, endpoint: j.endpoint, subscription: j }, { onConflict: 'endpoint' })
      if (e2) throw e2
      setState('on')
      await supabase.functions.invoke('notify', { body: { action: 'test' } })
    } catch (e) { setMsg((e as Error).message) }
  }
  const disable = async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) { await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe() }
    setState('off')
  }

  if (state === 'loading' || state === 'unsupported' || state === 'on') return null
  return (
    <div className="card flex items-center gap-3 text-sm">
      <div className="text-2xl">🔔</div>
      <div className="flex-1">
        {state === 'on' && <><b className="text-navy-900">Promemoria attivi</b><div className="text-slate-500">Il lunedì ti ricordiamo il questionario wellness.</div></>}
        {state === 'off' && <><b className="text-navy-900">Promemoria del lunedì</b><div className="text-slate-500">Una notifica per ricordarti il questionario wellness.</div></>}
        {state === 'denied' && <div className="text-slate-500">Notifiche bloccate: riattivale dalle impostazioni del telefono per questa app.</div>}
        {state === 'ios-install' && <div className="text-slate-500">Su iPhone le notifiche funzionano solo dall'app installata: tocca <b>Condividi → Aggiungi alla schermata Home</b>, poi apri ODV app da lì.</div>}
        {msg && <div className="text-rosa text-xs mt-1">{msg}</div>}
      </div>
      {state === 'off' && <button className="btn-accent !py-2" onClick={enable}>Attiva</button>}
      {state === 'on' && <button className="text-xs text-slate-400" onClick={disable}>disattiva</button>}
    </div>
  )
}
