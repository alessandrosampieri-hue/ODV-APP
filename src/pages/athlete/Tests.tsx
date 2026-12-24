import { useAuth } from '../../lib/auth'
import TestsView from '../../components/TestsView'

export default function AthleteTests() {
  const { profile } = useAuth()
  if (!profile) return null
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">I tuoi test</h1>
        <p className="text-sm text-slate-500">I tuoi valori a confronto con la media della squadra.</p>
      </div>
      <TestsView athleteId={profile.id} />
    </div>
  )
}
