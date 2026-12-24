import { toISO } from './dates'

export interface ParsedMatch { date: string; time: string; opponent: string; home: boolean; venue: string; notes: string }

const norm = (v: unknown) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

function toDate(v: unknown): string {
  if (v instanceof Date) return toISO(new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()))
  if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return toISO(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) }
  const s = String(v ?? '').trim()
  let m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return toISO(new Date(y, +m[2] - 1, +m[1])) }
  m = s.match(/(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : ''
}
function toTime(v: unknown): string {
  if (v instanceof Date) return `${String(v.getUTCHours()).padStart(2, '0')}:${String(v.getUTCMinutes()).padStart(2, '0')}`
  if (typeof v === 'number' && v < 1) { const mins = Math.round(v * 1440); return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}` }
  const m = String(v ?? '').match(/(\d{1,2})[:.](\d{2})/)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}

/** Legge un foglio di partite. Riconosce le intestazioni in italiano. */
export function parseMatchesSheet(data: unknown[][], ourTeam: string): ParsedMatch[] {
  const hIdx = data.slice(0, 15).findIndex((r) => (r ?? []).some((c) => /^data\b/.test(norm(c))))
  if (hIdx < 0) return []
  const h = data[hIdx].map(norm)
  const used = new Set<number>()
  const col = (re: RegExp) => { const i = h.findIndex((x, j) => !used.has(j) && re.test(x)); if (i >= 0) used.add(i); return i }
  const cDate = col(/^data/), cTime = col(/^(ora|orario)/)
  const cWhere = col(/casa ?\/ ?trasf|^c ?\/ ?t$|^dove|^in casa/)
  const cOpp = col(/avversari|^squadra$|^contro|^opponent/)
  const cHomeTeam = col(/(squadra )?(casa|locale)$/), cAway = col(/ospit/)
  const cVenue = col(/palestra|campo|impianto|luogo|indirizzo/)
  const cNotes = col(/^note/)
  if (cDate < 0) return []
  const mine = norm(ourTeam)
  const out: ParsedMatch[] = []
  for (const r of data.slice(hIdx + 1)) {
    if (!r || r.every((c) => c === null || c === '')) continue
    const date = toDate(r[cDate])
    let opponent = '', home = true
    if (cOpp >= 0) {
      opponent = String(r[cOpp] ?? '').trim()
      if (cWhere >= 0) { const w = norm(r[cWhere]); home = !/^(t|trasf|fuori|away|no)/.test(w) }
    } else if (cHomeTeam >= 0 && cAway >= 0) {
      const a = String(r[cHomeTeam] ?? '').trim(), b = String(r[cAway] ?? '').trim()
      if (mine && norm(b).includes(mine)) { opponent = a; home = false }
      else if (mine && norm(a).includes(mine)) { opponent = b; home = true }
      else { opponent = mine ? '' : `${a} – ${b}`; home = true }
    }
    if (!date && !opponent) continue
    out.push({ date, time: cTime >= 0 ? toTime(r[cTime]) : '', opponent, home, venue: cVenue >= 0 ? String(r[cVenue] ?? '').trim() : '', notes: cNotes >= 0 ? String(r[cNotes] ?? '').trim() : '' })
  }
  return out
}
