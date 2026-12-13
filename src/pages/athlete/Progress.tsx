import { useAuth } from '../../lib/auth'
import AthleteCharts from '../../components/AthleteCharts'

export default function AthleteProgress() {
  const { profile } = useAuth()
  if (!profile) return null
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold text-navy-900">I tuoi progressi</h1>
      <AthleteCharts athleteId={profile.id} />
    </div>
  )
}
