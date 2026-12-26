export type Better = 'up' | 'down' | null

export interface TestDef {
  code: string
  label: string
  unit: string
  sides: ('' | 'dx' | 'sn')[]
  trials: number
  better: Better
  decimals: number
  derived?: boolean
  hint?: string
}

/** Batteria di test della squadra. Altezze e salti in cm. */
export const TESTS: TestDef[] = [
  { code: 'height_cm', label: 'Statura senza scarpe', unit: 'cm', sides: [''], trials: 1, better: null, decimals: 0 },
  { code: 'weight_kg', label: 'Peso senza scarpe', unit: 'kg', sides: [''], trials: 1, better: null, decimals: 1 },
  { code: 'bmi', label: 'BMI', unit: 'kg/m²', sides: [''], trials: 1, better: null, decimals: 1, derived: true },
  { code: 'reach1_cm', label: 'Reach a 1 mano', unit: 'cm', sides: [''], trials: 1, better: null, decimals: 0, hint: 'con scarpe' },
  { code: 'reach2_cm', label: 'Reach a 2 mani', unit: 'cm', sides: [''], trials: 1, better: null, decimals: 0, hint: 'con scarpe' },
  { code: 'spike_jump_cm', label: 'Salto di rincorsa (Vertec)', unit: 'cm', sides: [''], trials: 2, better: 'up', decimals: 0 },
  { code: 'elev_spike_cm', label: 'Elevazione in attacco', unit: 'cm', sides: [''], trials: 1, better: 'up', decimals: 0, derived: true, hint: 'salto di rincorsa − reach 1 mano iniziale' },
  { code: 'block_jump_cm', label: 'Salto a muro (Vertec)', unit: 'cm', sides: [''], trials: 2, better: 'up', decimals: 0 },
  { code: 'elev_block_cm', label: 'Elevazione a muro', unit: 'cm', sides: [''], trials: 1, better: 'up', decimals: 0, derived: true, hint: 'salto a muro − reach 2 mani iniziale' },
  { code: 'ttest_s', label: 'T-test', unit: 's', sides: ['dx', 'sn'], trials: 1, better: 'down', decimals: 2, hint: 'più basso = meglio' },
  { code: 'medball_m', label: 'Lancio palla medica 3 kg', unit: 'm', sides: [''], trials: 1, better: 'up', decimals: 2, hint: 'potenza arti superiori' },
  { code: 'ankle_cm', label: 'Ankle test (piede-muro)', unit: 'cm', sides: ['dx', 'sn'], trials: 1, better: 'up', decimals: 1, hint: 'più alto = meglio' },
  { code: 'backscratch_cm', label: 'Back stretch (pugni)', unit: 'cm', sides: ['dx', 'sn'], trials: 1, better: 'down', decimals: 1, hint: 'distanza tra i pugni, più basso = meglio' },
  { code: 'squat_load_kg', label: 'Squat · carico', unit: 'kg', sides: [''], trials: 1, better: null, decimals: 1 },
  { code: 'squat_reps', label: 'Squat · ripetizioni', unit: 'rip', sides: [''], trials: 1, better: null, decimals: 0 },
  { code: 'squat_rpe', label: 'Squat · RPE ultima rip', unit: '1-10', sides: [''], trials: 1, better: null, decimals: 1, hint: 'facoltativo' },
  { code: 'squat_1rm_kg', label: '1RM squat stimato', unit: 'kg', sides: [''], trials: 1, better: 'up', decimals: 1, derived: true, hint: 'Brzycki con ripetizioni in riserva da RPE' },
  { code: 'squat_rel', label: '1RM squat / peso corporeo', unit: 'kg/kg', sides: [''], trials: 1, better: 'up', decimals: 2, derived: true },
  { code: 'height_shoes_cm', label: 'Statura con scarpe', unit: 'cm', sides: [''], trials: 1, better: null, decimals: 0 },
  { code: 'weight_shoes_kg', label: 'Peso con scarpe', unit: 'kg', sides: [''], trials: 1, better: null, decimals: 1 },
]
export const INPUT_TESTS = TESTS.filter((t) => !t.derived)
export const testDef = (code: string) => TESTS.find((t) => t.code === code)!

export interface TestSession { id: string; name: string; phase: string; date: string }
export interface TestResult { id?: string; test_session_id: string; athlete_id: string; test_code: string; side: string; trial: number; value: number }

export const sideLabel = (s: string) => (s === 'dx' ? 'DX' : s === 'sn' ? 'SN' : '')

/** valore migliore per atleta/sessione/test/lato */
export function bestOf(results: TestResult[], code: string, side: string): number | null {
  const v = results.filter((r) => r.test_code === code && r.side === side).map((r) => Number(r.value))
  if (!v.length) return null
  return testDef(code).better === 'down' ? Math.min(...v) : Math.max(...v)
}

/** valore (anche derivato) per una sessione di un'atleta.
 *  baseReach: reach del primo test (l'elevazione si calcola sempre su quello). */
export function valueFor(results: TestResult[], code: string, side: string, baseReach?: { r1: number | null; r2: number | null }): number | null {
  if (code === 'bmi') {
    const h = bestOf(results, 'height_cm', ''), w = bestOf(results, 'weight_kg', '')
    return h && w ? w / (h / 100) ** 2 : null
  }
  if (code === 'squat_1rm_kg') return squat1RM(results)
  if (code === 'squat_rel') {
    const r = squat1RM(results), w = bestOf(results, 'weight_kg', '')
    return r !== null && w ? r / w : null
  }
  if (code === 'elev_spike_cm') {
    const j = bestOf(results, 'spike_jump_cm', ''), r = baseReach ? baseReach.r1 : bestOf(results, 'reach1_cm', '')
    return j !== null && r !== null ? j - r : null
  }
  if (code === 'elev_block_cm') {
    const j = bestOf(results, 'block_jump_cm', ''), r = baseReach ? baseReach.r2 : bestOf(results, 'reach2_cm', '')
    return j !== null && r !== null ? j - r : null
  }
  return bestOf(results, code, side)
}

/** 1RM stimato (Brzycki 1993): carico × 36 / (37 − ripetizioni).
 *  Se c'è l'RPE dell'ultima ripetizione, si aggiungono le ripetizioni in riserva (RIR = 10 − RPE; Helms et al. 2016).
 *  Affidabile fino a ~10 ripetizioni totali. */
export function squat1RM(results: TestResult[]): number | null {
  const load = bestOf(results, 'squat_load_kg', ''), reps = bestOf(results, 'squat_reps', '')
  if (load === null || reps === null || reps < 1) return null
  const rpe = bestOf(results, 'squat_rpe', '')
  const rir = rpe !== null && rpe >= 5 && rpe <= 10 ? 10 - rpe : 0
  const n = reps + rir
  return n >= 37 ? null : load * 36 / (37 - n)
}

export const fmtVal = (v: number | null | undefined, d: number) => (v === null || v === undefined || Number.isNaN(v) ? '–' : v.toFixed(d).replace('.', ','))

/** colonne di input nel modello Excel del preparatore (indice 0 = colonna A) */
const m = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(+v.replace(',', '.')) ? +v.replace(',', '.') : null)
const toCm = (v: number | null) => (v === null ? null : v < 4 ? Math.round(v * 1000) / 10 : v) // metri → cm

export interface ImportedRow { role: string; first: string; last: string; values: { code: string; side: string; trial: number; value: number }[] }

export function parseCoachTemplate(data: unknown[][]): ImportedRow[] {
  const out: ImportedRow[] = []
  for (let i = 2; i < data.length; i++) {
    const r = data[i] ?? []
    const first = typeof r[2] === 'string' ? r[2].trim() : ''
    if (!first) continue
    const role = typeof r[1] === 'string' ? r[1] : ''
    if (/media/i.test(role) || /media/i.test(first)) continue
    const vals: ImportedRow['values'] = []
    const push = (code: string, side: string, trial: number, v: number | null) => { if (v !== null) vals.push({ code, side, trial, value: v }) }
    push('height_cm', '', 1, toCm(m(r[6])))
    push('weight_kg', '', 1, m(r[7]))
    push('reach1_cm', '', 1, toCm(m(r[9])))
    push('reach2_cm', '', 1, toCm(m(r[10])))
    push('spike_jump_cm', '', 1, toCm(m(r[11])))
    push('spike_jump_cm', '', 2, toCm(m(r[12])))
    push('block_jump_cm', '', 1, toCm(m(r[16])))
    push('block_jump_cm', '', 2, toCm(m(r[17])))
    push('ttest_s', 'dx', 1, m(r[21]))
    push('ttest_s', 'sn', 1, m(r[22]))
    push('medball_m', '', 1, m(r[23]))
    push('ankle_cm', 'dx', 1, m(r[24]))
    push('ankle_cm', 'sn', 1, m(r[25]))
    push('backscratch_cm', 'dx', 1, m(r[27]))
    push('backscratch_cm', 'sn', 1, m(r[28]))
    push('height_shoes_cm', '', 1, toCm(m(r[30])))
    push('weight_shoes_kg', '', 1, m(r[31]))
    out.push({ role, first, last: typeof r[3] === 'string' ? r[3].trim() : '', values: vals })
  }
  return out
}

/** Soglie di asimmetria DX-SN (differenza assoluta, cm).
 *  Ankle: Hoch & McKeon 2011 riportano 1-2 cm in soggetti sani; errore di misura (SEM) ~0,4-0,6 cm.
 *  Back stretch: nessuna soglia validata in cm: proposta pratica del preparatore/Claude. */
export const ASYM: Record<string, { warn: number; flag: number; label: string }> = {
  ankle_cm: { warn: 1.5, flag: 2, label: 'Ankle test' },
  backscratch_cm: { warn: 3, flag: 5, label: 'Back stretch' },
}
export function asymmetry(results: TestResult[], code: string) {
  const dx = bestOf(results, code, 'dx'), sn = bestOf(results, code, 'sn')
  if (dx === null || sn === null) return null
  const d = Math.abs(dx - sn), th = ASYM[code]
  const level: 'ok' | 'warn' | 'flag' = d >= th.flag ? 'flag' : d >= th.warn ? 'warn' : 'ok'
  // lato "peggiore": ankle = distanza minore; back stretch = distanza maggiore
  const worse = d === 0 ? '' : code === 'ankle_cm' ? (dx < sn ? 'dx' : 'sn') : dx > sn ? 'dx' : 'sn'
  return { dx, sn, d, level, worse }
}
export const asymClass = (l: 'ok' | 'warn' | 'flag') => (l === 'flag' ? 'bg-rose-100 text-rose-700' : l === 'warn' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-50 text-emerald-700')
