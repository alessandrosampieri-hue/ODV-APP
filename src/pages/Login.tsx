import { useState } from 'react'
import { useAuth } from '../lib/auth'
import Logo, { Credit, ASLogo } from '../components/Logo'

export default function Login() {
  const { signIn } = useAuth()
  const [username, setUsername] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    setError(await signIn(username, code))
    setBusy(false)
  }

  return (
    <div className="min-h-screen bg-navy-950 relative overflow-hidden flex items-center justify-center p-6">
      <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-rosa/30 blur-3xl" />
      <div className="absolute -bottom-32 -left-20 w-80 h-80 rounded-full bg-sky-brand/30 blur-3xl" />
      <form onSubmit={submit} className="relative w-full max-w-sm">
        <div className="flex flex-col items-center text-white mb-8">
          <div className="flex items-center gap-4"><Logo className="w-28 h-28 drop-shadow-xl ring-4 ring-white/10" /><ASLogo className="w-20 h-20 drop-shadow-xl ring-4 ring-white/10" /></div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight">ODV app</h1>
          <p className="text-sky-200/80 text-sm">ODV Rio-Saonara · Monitoraggio carichi</p>
        </div>
        <div className="bg-white rounded-3xl p-6 shadow-2xl space-y-4">
          <div>
            <label className="label">Nome utente</label>
            <input className="input" autoCapitalize="none" autoCorrect="off" value={username}
              onChange={(e) => setUsername(e.target.value)} placeholder="es. giulia.r" required />
          </div>
          <div>
            <label className="label">Codice personale</label>
            <input className="input tracking-[0.3em] text-lg" type="password" inputMode="numeric" value={code}
              onChange={(e) => setCode(e.target.value)} placeholder="••••••" required />
          </div>
          {error && <p className="text-sm text-rosa font-medium">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Accesso…' : 'Entra'}</button>
          <p className="text-xs text-slate-400 text-center">Hai dimenticato il codice? Chiedilo al preparatore.</p>
        </div>
        <div className="mt-6"><Credit dark /></div>
      </form>
    </div>
  )
}
