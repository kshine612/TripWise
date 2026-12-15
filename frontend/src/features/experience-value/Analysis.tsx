import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bar, ErrorBox, Field, Loading, Page, Verdict } from '../../components/ui';
import { useAction, useLoad } from '../../hooks/useAsync';
import { api } from '../../services/api';
import type { Comparison, Experience, Trip } from '../../types';
import { activityNames, clean, rupees } from '../../utils/format';

type Scored = Experience & { score: number; cost: number; valuePer100: number };

export default function Analysis() {
  const { tripId } = useParams();
  const { data, error } = useLoad(async () => {
    const trip = await api<Trip>(`/trips/${tripId}`);
    const city = trip.request.destination ?? trip.request.origin.city;
    const experiences = await api<Experience[]>(`/experiences?city=${encodeURIComponent(city)}`);
    const keys = [...new Set(trip.itineraries.flatMap((i) => i.experienceKeys))].slice(0, 50);
    const scored = keys.length ? await api<Scored[]>('/experience/evaluate', { request: trip.request, keys }) : [];
    return { trip, experiences, scored };
  }, [tripId]);
  const [pick, setPick] = useState<string[]>(['', '', '', '']);
  const [result, setResult] = useState<{ comparison: Comparison; bestWithinBudget: { items: Experience[]; cost: number; score: number; unspent: number } | null }>();
  const cmp = useAction();
  if (!data) return <Page title="Budget and experience analysis">{error ? <ErrorBox message={error} /> : <Loading />}</Page>;
  const { trip, experiences, scored } = data;
  const main = trip.itineraries.filter((i) => i.type !== 'alternative');
  const maxValue = Math.max(...scored.map((s) => s.valuePer100), 1);
  const select = (slot: number) => (
    <select className="input" value={pick[slot]} onChange={(e) => setPick(pick.map((v, i) => (i === slot ? e.target.value : v)))}>
      <option value="">{slot % 2 ? 'Add a second (optional)' : 'Choose…'}</option>
      {experiences.map((x) => <option key={x.key} value={x.key}>{clean(x.name)} ({rupees(x.price)}/person)</option>)}
    </select>
  );
  return (
    <Page title="Budget and experience analysis" actions={<Link className="btn-ghost" to={`/plans/${trip.id}`}>Back to plans</Link>}>
      <div className="grid gap-4 md:grid-cols-3">{main.map((i) => (
        <section key={i.id} className="card"><span className="chip">{i.type.replace('_', ' ')}</span><p className="my-2 text-sm font-semibold">{activityNames(i.stops)}</p>
          {Object.entries(i.costs).map(([k, v]) => <Bar key={k} label={k} value={v} max={trip.budget} text={rupees(v)} />)}
          <Bar label="unspent" value={i.remainingBudget} max={trip.budget} text={rupees(i.remainingBudget)} /></section>))}
      </div>
      <section className="card mt-4"><h2 className="mb-3">Value for money (experience points per ₹100, for your group)</h2>
        <div className="grid gap-x-8 sm:grid-cols-2">{[...scored].sort((a, b) => b.valuePer100 - a.valuePer100).slice(0, 14).map((s) => <Bar key={s.key} label={`${clean(s.name)} · score ${s.score} · ${rupees(s.cost)}`} value={s.valuePer100} max={maxValue} />)}</div>
      </section>
      <section className="card mt-4">
        <h2>Compare two combinations</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label="Combination A"><div className="space-y-2">{select(0)}{select(1)}</div></Field>
          <Field label="Combination B"><div className="space-y-2">{select(2)}{select(3)}</div></Field>
        </div>
        <button className="btn mt-3" disabled={cmp.busy || !pick[0] || !pick[2]} onClick={() => cmp.run(async () => setResult(await api('/experience/compare', { request: trip.request, a: [pick[0], pick[1]].filter(Boolean), b: [pick[2], pick[3]].filter(Boolean) })))}>Is B worth it?</button>
        <ErrorBox message={cmp.error} />
      </section>
      {result && <div className="mt-4 space-y-4"><Verdict title="A versus B" c={result.comparison} />
        {result.bestWithinBudget && <p className="card text-sm"><b>Best combination if the whole budget went on activities:</b> {result.bestWithinBudget.items.map((x) => clean(x.name)).join(' + ')} · {rupees(result.bestWithinBudget.cost)} · score {result.bestWithinBudget.score} · {rupees(result.bestWithinBudget.unspent)} unspent (before travel and food).</p>}
      </div>}
    </Page>
  );
}
