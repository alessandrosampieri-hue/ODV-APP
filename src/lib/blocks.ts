import { addDays, fromISO } from './dates'
import type { Block, BlockSession } from './types'

/** settimana del blocco (1..weeks) per una data, oppure null se fuori dal blocco */
export function blockWeek(b: Block, date: string): number | null {
  const diff = Math.floor((fromISO(date).getTime() - fromISO(b.start_date).getTime()) / 86400000)
  if (diff < 0) return null
  const w = Math.floor(diff / 7) + 1
  return w <= b.weeks ? w : null
}
export const blockEnd = (b: Block) => addDays(b.start_date, b.weeks * 7 - 1)
export const sessionDate = (b: Block, s: BlockSession, week: number) => addDays(b.start_date, (week - 1) * 7 + s.weekday - 1)

export const SECTIONS = ['Warm-up', 'Core', 'Parte centrale', 'Jump set A', 'Jump set B', 'Jump set C', 'Superserie', 'Defaticamento']
export const WEEKDAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica']
export const uid = () => crypto.randomUUID()
