import { Bar, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import type { WeekMetrics, WellnessPoint } from '../lib/metrics'
import { fmt } from '../lib/dates'

const NAVY = '#0f2547', SKY = '#2f8fe0', ROSA = '#ec4f93', GRID = '#e2e8f0'

export interface TeamWeek { week: string; avg_total: number; avg_weights: number }

export function WeeklyLoadChart({ total, weights, team }: { total: WeekMetrics[]; weights: WeekMetrics[]; team?: TeamWeek[] }) {
  const tm = new Map((team ?? []).map((t) => [t.week, t]))
  const data = total.map((t, i) => ({ week: fmt(t.week), totale: t.load, pesi: weights[i]?.load ?? 0, squadra: tm.get(t.week)?.avg_total ?? null }))
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="week" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <Tooltip formatter={(v) => `${v} UA`} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="totale" name="Carico totale" fill={SKY} radius={[6, 6, 0, 0]} isAnimationActive={false} />
        <Line dataKey="pesi" name="Carico pesi" stroke={ROSA} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
        {team && <Line dataKey="squadra" name="Media squadra (totale)" stroke={NAVY} strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function MonotonyStrainChart({ data }: { data: WeekMetrics[] }) {
  const d = data.map((w) => ({ week: fmt(w.week), monotonia: w.monotony, strain: w.strain }))
  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={d} margin={{ top: 8, right: 0, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="week" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis yAxisId="s" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis yAxisId="m" orientation="right" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} domain={[0, 'auto']} />
        <Tooltip />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar yAxisId="s" dataKey="strain" name="Strain" fill={NAVY} radius={[6, 6, 0, 0]} isAnimationActive={false} />
        <Line yAxisId="m" dataKey="monotonia" name="Monotonia" stroke={ROSA} strokeWidth={2.5} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function WellnessChart({ data }: { data: WellnessPoint[] }) {
  const d = data.map((p) => ({ date: fmt(p.date), totale: p.total, z: p.z }))
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={d} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis domain={[5, 25]} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <Tooltip />
        <ReferenceLine y={15} stroke={GRID} strokeDasharray="4 4" />
        <Line dataKey="totale" name="Wellness (5-25)" stroke={SKY} strokeWidth={2.5} dot={{ r: 4, fill: SKY }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}
