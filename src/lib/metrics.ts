import type { SessionLog, Wellness } from './types'
import { addDays, mondayOf } from './dates'

export type LoadKind = 'total' | 'weights'

export const sessionLoad = (s: SessionLog, kind: LoadKind): number => {
  if (s.absent) return 0
  if (kind === 'weights') return (s.rpe_weights ?? 0) * (s.duration_weights ?? 0)
  return (s.rpe_total ?? 0) * (s.duration_total ?? 0)
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const sd = (a: number[]) => {
  if (a.length < 2) return 0
  const m = mean(a)
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1))
}

export interface WeekMetrics {
  week: string        // lunedì della settimana (ISO)
  load: number        // somma sRPE (UA)
  monotony: number | null
  strain: number | null
  sessions: number
}

/** Metriche settimanali (Foster 1998) su 7 valori giornalieri, giorni senza seduta = 0 */
export function weeklyMetrics(logs: SessionLog[], kind: LoadKind, fromWeek: string, toWeek: string): WeekMetrics[] {
  const byDate = new Map<string, number>()
  for (const l of logs) byDate.set(l.date, (byDate.get(l.date) ?? 0) + sessionLoad(l, kind))
  const out: WeekMetrics[] = []
  for (let w = mondayOf(fromWeek); w <= toWeek; w = addDays(w, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => byDate.get(addDays(w, i)) ?? 0)
    const load = days.reduce((a, b) => a + b, 0)
    const s = sd(days)
    const monotony = load > 0 && s > 0 ? mean(days) / s : null
    out.push({
      week: w,
      load,
      monotony: monotony !== null ? +monotony.toFixed(2) : null,
      strain: monotony !== null ? Math.round(load * monotony) : null,
      sessions: days.filter((d) => d > 0).length,
    })
  }
  return out
}

/** ACWR con medie mobili esponenziali 7/28 giorni (solo descrittivo) */
export function acwrSeries(logs: SessionLog[], kind: LoadKind, from: string, to: string) {
  const byDate = new Map<string, number>()
  for (const l of logs) byDate.set(l.date, (byDate.get(l.date) ?? 0) + sessionLoad(l, kind))
  const la = 2 / (7 + 1), lc = 2 / (28 + 1)
  let a = 0, c = 0
  const out: { date: string; acwr: number | null }[] = []
  let i = 0
  for (let d = from; d <= to; d = addDays(d, 1), i++) {
    const v = byDate.get(d) ?? 0
    a = v * la + (1 - la) * a
    c = v * lc + (1 - lc) * c
    out.push({ date: d, acwr: i >= 21 && c > 0 ? +(a / c).toFixed(2) : null })
  }
  return out
}

export const wellnessTotal = (w: Wellness) => w.fatigue + w.sleep + w.soreness + w.stress + w.mood

export interface WellnessPoint { date: string; total: number; z: number | null; flag: boolean }

/** z-score rispetto alla baseline individuale (tutte le misure precedenti, minimo 3) */
export function wellnessZ(entries: Wellness[]): WellnessPoint[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
  const pts: WellnessPoint[] = []
  sorted.forEach((w, i) => {
    const prev = sorted.slice(0, i).map(wellnessTotal)
    const total = wellnessTotal(w)
    let z: number | null = null
    if (prev.length >= 3) {
      const s = sd(prev)
      z = s > 0 ? +((total - mean(prev)) / s).toFixed(2) : 0
    }
    pts.push({ date: w.date, total, z, flag: false })
  })
  // segnalazione: z ≤ −1 per due lunedì consecutivi
  for (let i = 1; i < pts.length; i++) {
    if ((pts[i].z ?? 0) <= -1 && (pts[i - 1].z ?? 0) <= -1) pts[i].flag = true
  }
  return pts
}

export const WELLNESS_ITEMS: { key: keyof Pick<Wellness, 'fatigue' | 'sleep' | 'soreness' | 'stress' | 'mood'>; label: string; low: string; high: string; emoji: string }[] = [
  { key: 'fatigue', label: 'Fatica', low: 'Sempre stanca', high: 'Molto fresca', emoji: '⚡' },
  { key: 'sleep', label: 'Qualità del sonno', low: 'Insonnia', high: 'Molto riposante', emoji: '🌙' },
  { key: 'soreness', label: 'Dolori muscolari', low: 'Molto doloranti', high: 'Nessun dolore', emoji: '💪' },
  { key: 'stress', label: 'Stress', low: 'Molto stressata', high: 'Molto rilassata', emoji: '🧘' },
  { key: 'mood', label: 'Umore', low: 'Molto giù', high: 'Molto positiva', emoji: '🙂' },
]

/** Scala CR-10 di Foster con ancoraggi verbali */
export const CR10: { v: number; label: string }[] = [
  { v: 0, label: 'Riposo' },
  { v: 1, label: 'Molto, molto facile' },
  { v: 2, label: 'Facile' },
  { v: 3, label: 'Moderata' },
  { v: 4, label: 'Abbastanza dura' },
  { v: 5, label: 'Dura' },
  { v: 6, label: 'Dura' },
  { v: 7, label: 'Molto dura' },
  { v: 8, label: 'Molto dura' },
  { v: 9, label: 'Molto dura' },
  { v: 10, label: 'Massimale' },
]
