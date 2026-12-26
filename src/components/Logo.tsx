export default function Logo({ className = 'w-9 h-9' }: { className?: string }) {
  return <img src="/logo-odv.png" alt="ODV Rio-Saonara" className={`${className} rounded-full bg-white object-contain`} />
}

/** Firma del preparatore: mostra il logo personale se presente in /public/logo-as.png */
export function Credit({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`flex items-center justify-center gap-2 text-xs ${dark ? 'text-white/50' : 'text-slate-400'}`}>
      <img src="/logo-as.png" alt="" className="h-6 w-auto" onError={(e) => { e.currentTarget.style.display = 'none' }} />
      <span>a cura di Alessandro Sampieri · preparazione atletica</span>
    </div>
  )
}
