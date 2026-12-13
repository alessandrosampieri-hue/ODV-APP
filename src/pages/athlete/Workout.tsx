import { useAuth } from '../../lib/auth'
import WorkoutView from '../../components/WorkoutView'

export default function AthleteWorkout() {
  const { profile } = useAuth()
  if (!profile) return null
  return <WorkoutView athleteId={profile.id} />
}
