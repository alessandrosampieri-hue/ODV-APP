import type { BlockSession } from './types'

export interface Occurrence { session: BlockSession; date: string; index: number }

/** tutte le sedute in calendario di una scheda, in ordine di data */
export function occurrences(sessions: BlockSession[]): Occurrence[] {
  return sessions
    .flatMap((s) => [...(s.dates ?? [])].sort().map((date, i) => ({ session: s, date, index: i + 1 })))
    .sort((a, b) => a.date.localeCompare(b.date) || a.session.sort - b.session.sort)
}
export function dateRange(sessions: BlockSession[]): [string, string] | null {
  const all = sessions.flatMap((s) => s.dates ?? []).sort()
  return all.length ? [all[0], all[all.length - 1]] : null
}
/** l'occorrenza da mostrare di default: oggi, altrimenti la prossima, altrimenti l'ultima */
export function defaultOccurrence(occ: Occurrence[], today: string): Occurrence | undefined {
  return occ.find((o) => o.date === today) ?? occ.find((o) => o.date > today) ?? occ[occ.length - 1]
}

export const SECTIONS = ['Warm-up', 'Core', 'Parte centrale', 'Jump set A', 'Jump set B', 'Jump set C', 'Superserie', 'Defaticamento']
export const uid = () => crypto.randomUUID()
