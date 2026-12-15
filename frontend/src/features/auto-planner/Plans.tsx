import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, Loading, Notices, Page, Verdict } from '../../components/ui';
import { useAction, useLoad } from '../../hooks/useAsync';
import { api } from '../../services/api';
import type { Trip } from '../../types';
import { activityNames, rupees } from '../../utils/format';
import { PlanCard } from '../itinerary/PlanCard';

const LABELS: Record<string, string> = { cheapest: 'Cheapest', best_experience: 'Best experience', balanced: 'Best balanced', surprise: 'Surprise idea', manual: 'Your plan', replanned: 'Replanned' };

export default function Plans() {
  const { tripId } = useParams();
  const { data: trip, error } = useLoad(() => api<Trip>(`/trips/${tripId}`), [tripId]);
  const reject = useAction();
  const navigate = useNavigate();
  if (!trip) return <Page title="Your plans">{error ? <ErrorBox message={error} /> : <Loading />}</Page>;
  const main = trip.itineraries.filter((i) => i.type in LABELS);
  const alternatives = trip.itineraries.filter((i) => i.type === 'alternative');
  const c = trip.comparison;
  return (
    <Page title="Your plans" subtitle={`${rupees(trip.budget)} · ${trip.request.people} people · ${trip.request.destination ?? trip.request.origin.city} · demo data`}
      actions={<><Link className="btn-ghost" to="/setup">Change inputs</Link><Link className="btn-ghost" to={`/analysis/${trip.id}`}>Budget and value analysis</Link><Link className="btn-ghost" to="/simulator">What-if simulator</Link></>}>
      <Notices items={c?.infeasibility} tone="red" />
      <Notices items={c?.notices} />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{main.map((it) => <PlanCard key={it.id} it={it} label={LABELS[it.type]} highlight={it.type === 'balanced'} />)}</div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {c?.extraSpend && <Verdict title="Is ₹500 more worth it?" c={c.extraSpend} />}
        {c?.upgrade && <Verdict title="Should you upgrade to the best experience?" c={c.upgrade} />}
      </div>
      {alternatives.length > 0 && <section className="card mt-4">
        <h2>Alternatives if you reject the recommendation</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">{alternatives.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>{activityNames(a.stops)} · {rupees(a.totalCost)} · score {a.experienceScore}</span><Link className="btn-ghost" to={`/itinerary/${a.id}`}>View</Link>
          </li>))}</ul>
      </section>}
      {main.some((i) => i.type === 'balanced') && <div className="mt-4">
        <button className="btn-ghost" disabled={reject.busy} onClick={() => reject.run(async () => {
          const rec = main.find((i) => i.type === 'balanced')!;
          const r = await api<{ tripId: number }>('/planner/auto', { ...trip.request, excludeKeys: [...(trip.request.excludeKeys ?? []), ...rec.experienceKeys] });
          navigate(`/plans/${r.tripId}`);
        })}>{reject.busy ? 'Searching…' : 'Reject the recommended activities and plan again'}</button>
        <ErrorBox message={reject.error} />
      </div>}
    </Page>
  );
}
