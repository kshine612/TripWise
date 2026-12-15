import { useNavigate } from 'react-router-dom';
import { ErrorBox, Page } from '../components/ui';
import { TripForm } from '../features/trip-setup/TripForm';
import { useAction } from '../hooks/useAsync';
import { useTripRequest } from '../hooks/useTripRequest';
import { api } from '../services/api';

export default function Setup() {
  const [request, update] = useTripRequest();
  const { busy, error, run } = useAction();
  const navigate = useNavigate();
  return (
    <Page title="Trip setup" subtitle="Budget, deadline, required accommodation and restrictions are never broken. Everything else is traded off.">
      <TripForm request={request} onChange={update} />
      <ErrorBox message={error} />
      <div className="mt-5 flex gap-3">
        <button className="btn" disabled={busy} onClick={() => run(async () => { const r = await api<{ tripId: number }>('/planner/auto', { ...request, mode: 'auto' }); navigate(`/plans/${r.tripId}`); })}>{busy ? 'Planning…' : 'Plan automatically'}</button>
        <button className="btn-ghost" onClick={() => navigate('/manual')}>Choose everything myself</button>
      </div>
    </Page>
  );
}
