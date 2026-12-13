export type Position = 'schiacciatrice' | 'opposto' | 'centrale' | 'palleggiatrice' | 'libero'
export const POSITIONS: Position[] = ['schiacciatrice', 'opposto', 'centrale', 'palleggiatrice', 'libero']

export interface Profile {
  id: string
  username: string
  full_name: string
  role: 'admin' | 'athlete'
  position: Position | null
  active: boolean
}

export interface SessionLog {
  id?: string
  athlete_id: string
  date: string
  rpe_weights: number | null
  duration_weights: number | null
  rpe_total: number | null
  duration_total: number | null
  absent: boolean
  notes: string | null
}

export interface Wellness {
  id?: string
  athlete_id: string
  date: string
  fatigue: number
  sleep: number
  soreness: number
  stress: number
  mood: number
}

export interface Match {
  id?: string
  date: string
  opponent: string
  home: boolean
  notes: string | null
}

export interface Prescription { date: string; sets: string; reps: string; load: string }

export interface Block {
  id: string
  name: string
  phase: string | null
  start_date: string
  weeks: number
}

export interface BlockSession {
  id: string
  block_id: string
  label: string
  weekday: number
  dates: string[]
  warmup: string | null
  notes: string | null
  sort: number
}

export interface BlockExercise {
  id: string
  block_session_id: string
  section: string
  sort: number
  name: string
  video_url: string | null
  tut: string | null
  intensity: string | null
  rest: string | null
  notes: string | null
  has_load: boolean
  prescriptions: Prescription[]
}

export interface ExerciseLog {
  id?: string
  athlete_id: string
  block_exercise_id: string
  session_date: string
  sets: number | null
  reps: string | null
  load_kg: number | null
  modified: boolean
  reason: string | null
  substitute_name: string | null
  notes: string | null
}
