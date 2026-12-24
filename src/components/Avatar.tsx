import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

/** riduce la foto a max 600 px (jpeg) prima del caricamento */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 600 / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.85))
}

export default function Avatar({ p, size = 64, editable = false, onChange }: { p: Profile; size?: number; editable?: boolean; onChange?: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    setUrl(null)
    if (p.photo_path) supabase.storage.from('foto').createSignedUrl(p.photo_path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null))
  }, [p.photo_path])
  const initials = (p.full_name || p.username).split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()

  const upload = async (f: File) => {
    setBusy(true); setErr('')
    try {
      const path = `${p.id}/foto-${Date.now()}.jpg`
      const { error } = await supabase.storage.from('foto').upload(path, await shrink(f), { contentType: 'image/jpeg' })
      if (error) throw error
      if (p.photo_path) await supabase.storage.from('foto').remove([p.photo_path])
      const { error: e2 } = await supabase.from('profiles').update({ photo_path: path }).eq('id', p.id)
      if (e2) throw e2
      onChange?.()
    } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }

  const circle = (
    <div style={{ width: size, height: size }} className="rounded-full overflow-hidden bg-gradient-to-br from-sky-brand to-navy-900 text-white grid place-items-center font-bold shrink-0 ring-2 ring-white shadow">
      {url ? <img src={url} alt="" className="w-full h-full object-cover" /> : <span style={{ fontSize: size / 2.8 }}>{initials}</span>}
    </div>
  )
  if (!editable) return circle
  return (
    <div className="flex flex-col items-center gap-1">
      <label className="relative cursor-pointer group" title="Carica foto">
        {circle}
        <span className="absolute -bottom-1 -right-1 bg-rosa text-white rounded-full w-7 h-7 grid place-items-center text-sm shadow">{busy ? '…' : '📷'}</span>
        <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </label>
      {err && <span className="text-[10px] text-rosa max-w-32 text-center">{err}</span>}
    </div>
  )
}
