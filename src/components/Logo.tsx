export default function Logo({ className = 'w-9 h-9' }: { className?: string }) {
  return <img src="/logo-odv.png" alt="ODV Rio-Saonara" className={`${className} rounded-full bg-white object-contain`} />
}

/** Firma dello sviluppatore */
export function Credit({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-2.5">
      <img src="/logo-as.png" alt="AS" className="h-10 w-10 rounded-lg bg-white object-contain p-0.5 shadow-sm" />
      <div className="leading-tight text-left">
        <div className={`text-xs ${dark ? 'text-white/70' : 'text-slate-500'}`}>Developed by <b className={dark ? 'text-white' : 'text-navy-900'}>Alessandro Sampieri</b></div>
        <div className={`text-[10px] uppercase tracking-wider ${dark ? 'text-white/40' : 'text-slate-400'}`}>Chinesiologo clinico · Preparatore fisico</div>
      </div>
    </div>
  )
}
