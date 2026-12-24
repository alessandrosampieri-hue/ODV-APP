import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import Login from './pages/Login'
import Layout from './components/Layout'
import AthleteHome from './pages/athlete/Home'
import AthleteProgress from './pages/athlete/Progress'
import AdminDashboard from './pages/admin/Dashboard'
import AdminAthletes from './pages/admin/Athletes'
import AdminAthleteDetail from './pages/admin/AthleteDetail'
import AdminEntry from './pages/admin/Entry'
import Calendar from './pages/Calendar'
import Lineup from './pages/Lineup'
import AdminBlocks from './pages/admin/Blocks'
import BlockEditor from './pages/admin/BlockEditor'
import AdminAthleteWorkout from './pages/admin/AthleteWorkout'
import AthleteWorkout from './pages/athlete/Workout'
import Logo from './components/Logo'
import { AdminTests, AdminTestSession } from './pages/admin/Tests'
import AthleteTests from './pages/athlete/Tests'

export default function App() {
  const { session, profile, profileError, loading, signOut } = useAuth()

  if (loading) return (
    <div className="min-h-screen grid place-items-center bg-navy-950"><Logo className="w-16 h-16 animate-pulse" /></div>
  )
  if (!session) return <Login />
  if (!profile) return (
    <div className="min-h-screen grid place-items-center p-6 text-center">
      <div className="card max-w-sm space-y-3"><p>Profilo non trovato. Contatta il preparatore.</p>
        {profileError && <p className="text-xs text-slate-400 break-all">Dettaglio: {profileError}</p>}
        <div className="flex gap-2 justify-center"><button className="btn-ghost" onClick={() => location.reload()}>Riprova</button><button className="btn-primary" onClick={signOut}>Esci</button></div></div>
    </div>
  )

  if (profile.role === 'admin') return (
    <Layout mode="admin">
      <Routes>
        <Route path="/" element={<AdminDashboard />} />
        <Route path="/atlete" element={<AdminAthletes />} />
        <Route path="/atlete/:id" element={<AdminAthleteDetail />} />
        <Route path="/inserisci" element={<AdminEntry />} />
        <Route path="/calendario" element={<Calendar />} />
        <Route path="/partite/:id" element={<Lineup />} />
        <Route path="/test" element={<AdminTests />} />
        <Route path="/test/:id" element={<AdminTestSession />} />
        <Route path="/schede" element={<AdminBlocks />} />
        <Route path="/schede/:id" element={<BlockEditor />} />
        <Route path="/atlete/:id/scheda" element={<AdminAthleteWorkout />} />
        <Route path="/atlete/:id/scheda/:blockId" element={<AdminAthleteWorkout />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  )

  if (profile.role === 'staff') return (
    <Layout mode="staff">
      <Routes>
        <Route path="/" element={<AdminDashboard />} />
        <Route path="/atlete" element={<AdminAthletes />} />
        <Route path="/atlete/:id" element={<AdminAthleteDetail />} />
        <Route path="/test" element={<AdminTests />} />
        <Route path="/test/:id" element={<AdminTestSession />} />
        <Route path="/calendario" element={<Calendar />} />
        <Route path="/partite/:id" element={<Lineup />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  )

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<AthleteHome />} />
        <Route path="/calendario" element={<Calendar />} />
        <Route path="/scheda" element={<AthleteWorkout />} />
        <Route path="/progressi" element={<AthleteProgress />} />
        <Route path="/test" element={<AthleteTests />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  )
}
