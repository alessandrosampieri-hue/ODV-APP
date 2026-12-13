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
