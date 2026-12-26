import { NavLink } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import Logo, { Credit, ASLogo } from './Logo'

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
)
const I = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  team: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
  plus: 'M12 5v14M5 12h14',
  cal: 'M3 7h18M7 3v4M17 3v4M4 5h16v15H4z',
  test: 'M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7.5 15h9',
  list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
}

export default function Layout({ children, mode = 'athlete' }: { children: ReactNode; mode?: 'admin' | 'staff' | 'athlete' }) {
  const { profile, signOut } = useAuth()
  const items = mode === 'admin'
    ? [
        { to: '/', label: 'Squadra', icon: I.home },
        { to: '/atlete', label: 'Atlete e Staff', icon: I.team },
        { to: '/schede', label: 'Schede', icon: I.list },
        { to: '/inserisci', label: 'Inserisci', icon: I.plus },
        { to: '/test', label: 'Test', icon: I.test },
        { to: '/calendario', label: 'Calendario', icon: I.cal },
      ]
    : mode === 'staff'
    ? [
        { to: '/', label: 'Squadra', icon: I.home },
        { to: '/atlete', label: 'Atlete', icon: I.team },
        { to: '/test', label: 'Test', icon: I.test },
        { to: '/calendario', label: 'Calendario', icon: I.cal },
      ]
    : [
        { to: '/', label: 'Oggi', icon: I.home },
        { to: '/scheda', label: 'Scheda', icon: I.list },
        { to: '/progressi', label: 'Progressi', icon: I.chart },
        { to: '/test', label: 'Test', icon: I.test },
        { to: '/calendario', label: 'Calendario', icon: I.cal },
      ]
  const first = profile?.full_name?.split(' ')[0] || profile?.username

  return (
    <div className="min-h-screen pb-24 md:pb-8">
      <header className="bg-navy-950 text-white">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="flex items-center -space-x-2"><Logo /><ASLogo className="w-7 h-7 ring-2 ring-navy-950" /></div>
          <div className="flex-1 leading-tight">
            <div className="font-bold tracking-tight">ODV app</div>
            <div className="text-xs text-sky-200/80">Ciao {first}{mode === 'admin' ? ' · admin' : mode === 'staff' ? ' · staff tecnico' : ''}</div>
          </div>
          <nav className="hidden md:flex gap-1">
            {items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.to === '/'}
                className={({ isActive }) => `px-3 py-1.5 rounded-lg text-sm font-medium ${isActive ? 'bg-white/15' : 'text-white/70 hover:text-white'}`}>
                {it.label}
              </NavLink>
            ))}
          </nav>
          <button onClick={signOut} className="text-xs text-white/70 hover:text-white">Esci</button>
        </div>
        <div className="h-1 bg-gradient-to-r from-sky-brand via-rosa to-navy-900" />
      </header>
      <main className="max-w-5xl mx-auto px-4 py-5">{children}<div className="mt-10 mb-2"><Credit /></div></main>
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.to === '/'}
              className={({ isActive }) => `flex-1 flex flex-col items-center py-2 text-[11px] font-medium ${isActive ? 'text-rosa' : 'text-slate-500'}`}>
              <Icon d={it.icon} />{it.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
