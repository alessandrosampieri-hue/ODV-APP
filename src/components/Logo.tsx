export default function Logo({ className = 'w-9 h-9' }: { className?: string }) {
  return <img src="/logo-odv.png" alt="ODV Rio-Saonara" className={`${className} rounded-full bg-white object-contain`} />
}

/** Firma dello sviluppatore */
export function Credit({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-2.5">
      <ASLogo className="h-10 w-10 shrink-0 shadow-sm" />
      <div className="leading-tight text-left">
        <div className={`text-xs ${dark ? 'text-white/70' : 'text-slate-500'}`}>Developed by <b className={dark ? 'text-white' : 'text-navy-900'}>Alessandro Sampieri</b></div>
        <div className={`text-[10px] uppercase tracking-wider ${dark ? 'text-white/40' : 'text-slate-400'}`}>Chinesiologo clinico · Preparatore fisico<br />Dottore di ricerca</div>
      </div>
    </div>
  )
}

/** Monogramma AS con palla da pallavolo */
export function ASLogo({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={`${className} rounded-full`} aria-label="Alessandro Sampieri">
      <circle cx="50" cy="50" r="49" fill="#fff" />
      <g fill="none" stroke="#c8102e" strokeOpacity="0.16" strokeWidth="2.6" strokeLinecap="round">
        <circle cx="50" cy="50" r="40" />
        <path d="M14 34c18 4 46 2 66-14M18 70c16-12 38-18 62-12M50 10c-14 18-16 48 0 80" />
      </g>
      <text x="40" y="68" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="68" fill="#111">A</text>
      <text x="62" y="84" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="70" fill="#c8102e">S</text>
    </svg>
  )
}
