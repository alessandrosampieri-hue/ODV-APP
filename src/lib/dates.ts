export const toISO = (d: Date) => {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}
export const fromISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = fromISO(s); d.setDate(d.getDate() + n); return toISO(d) }
export const today = () => toISO(new Date())
/** 1 = lunedì … 7 = domenica */
export const weekday = (s: string) => ((fromISO(s).getDay() + 6) % 7) + 1
export const mondayOf = (s: string) => addDays(s, -(weekday(s) - 1))
const GIORNI = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica']
export const weekdayName = (s: string) => GIORNI[weekday(s) - 1]
export const fmt = (s: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  fromISO(s).toLocaleDateString('it-IT', opts)
export const fmtLong = (s: string) => fromISO(s).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

/** Giorni di allenamento previsti: lun (pesi+totale), mar (totale), gio (pesi+totale) */
export const TRAINING_DAYS: Record<number, { weights: boolean; total: boolean; defaultWeights?: number }> = {
  1: { weights: true, total: true, defaultWeights: 40 },
  2: { weights: false, total: true },
  4: { weights: true, total: true },
}
export const dayPlan = (s: string) => TRAINING_DAYS[weekday(s)] ?? { weights: true, total: true }
