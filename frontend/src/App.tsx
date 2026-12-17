import { NavLink, Route, Routes } from 'react-router-dom';
import Landing from './pages/Landing';
import Setup from './pages/Setup';
import Surprise from './pages/Surprise';
import TripManager from './pages/TripManager';
import Plans from './features/auto-planner/Plans';
import Manual from './features/manual-planner/Manual';
import Analysis from './features/experience-value/Analysis';
import Group from './features/group-planner/Group';
import Simulator from './features/simulator/Simulator';
import Login from './pages/Login';
import { Loading } from './components/ui';
import { useAuth } from './services/auth';
import ItineraryPage from './features/itinerary/ItineraryPage';

const NAV = [['/setup', 'Plan a trip'], ['/manual', 'Manual'], ['/group', 'Group'], ['/simulator', 'What-if'], ['/surprise', 'Surprise Me']];

export default function App() {
  const { user, loading, logout } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Login />;
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 text-sm">
          <NavLink to="/" className="text-lg font-extrabold text-brand">Trip<span className="text-accent">Wise</span></NavLink>
          {NAV.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'font-semibold text-brand' : 'text-slate-600')}>{label}</NavLink>)}
          <span className="ml-auto text-slate-600">{user.name}</span>
          <button className="cursor-pointer text-slate-600 underline" onClick={() => void logout()}>Sign out</button>
          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Demo data</span>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/plans/:tripId" element={<Plans />} />
        <Route path="/itinerary/:id" element={<ItineraryPage />} />
        <Route path="/analysis/:tripId" element={<Analysis />} />
        <Route path="/manual" element={<Manual />} />
        <Route path="/group/:code?" element={<Group />} />
        <Route path="/simulator" element={<Simulator />} />
        <Route path="/manage/:id" element={<TripManager />} />
        <Route path="/surprise" element={<Surprise />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </>
  );
}
