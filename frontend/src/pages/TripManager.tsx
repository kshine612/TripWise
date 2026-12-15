import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, Field, Loading, Page } from '../components/ui';
import { TripMap } from '../features/map/TripMap';
import { Timeline } from '../features/itinerary/Timeline';
import { useAction, useLoad } from '../hooks/useAsync';
import { api } from '../services/api';
import type { Disruption, DisruptionScenario, Itinerary, SavedItinerary, Stop, Trip } from '../types';
import { clean, fmtTime, rupees } from '../utils/format';

interface Result { feasible: boolean; message: string; updated: Itinerary & { id?: number }; removed: (Stop & { reason: string })[]; added: (Stop & { reason: string })[]; retimed: { name: string; from: number; to: number; reason: string }[]; costDifference: number; newReturnTime: number }

export default function TripManager() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, error } = useLoad(async () => {
    const it = await api<SavedItinerary>(`/itineraries/${id}`);
    const [trip, scenarios] = await Promise.all([api<Trip>(`/trips/${it.tripId}`), api<DisruptionScenario[]>('/replanning/scenarios')]);
    return { it, trip, scenarios };
  }, [id]);
  const [d, setD] = useState<Disruption>({ type: 'activity_delay', delayMinutes: 45 });
  const [result, setResult] = useState<Result>();
  const { busy, error: failed, run } = useAction();
  if (!data) return <Page title="Trip manager">{error ? <ErrorBox message={error} /> : <Loading />}</Page>;
  const { it, trip, scenarios } = data;
  const change = (patch: Partial<Disruption>) => { setD({ ...d, ...patch }); setResult(undefined); };
  const changes = result ? [...result.removed.map((s) => `Removed ${clean(s.name)}: ${s.reason}`), ...result.added.map((s) => `Added ${clean(s.name)}: ${s.reason}`), ...result.retimed.map((s) => `${clean(s.name)} moved from ${fmtTime(s.from)} to ${fmtTime(s.to)}: ${s.reason}`)] : [];
  return (
    <Page title="Dynamic trip manager" subtitle="Simulate something going wrong and TripWise re-optimises what is left." actions={<Link className="btn-ghost" to={`/itinerary/${it.id}`}>Back to itinerary</Link>}>
      <section className="card grid gap-3 sm:grid-cols-4">
        <Field label="What happened"><select className="input" value={d.type} onChange={(e) => { const s = scenarios.find((x) => x.type === e.target.value)!; setD({ type: s.type, stopIndex: d.stopIndex, ...(s.params as Partial<Disruption>) }); setResult(undefined); }}>{scenarios.map((s) => <option key={s.id} value={s.type}>{s.name}</option>)}</select></Field>
        <Field label="At which stop"><select className="input" value={d.stopIndex ?? ''} onChange={(e) => change({ stopIndex: e.target.value === '' ? undefined : Number(e.target.value) })}><option value="">Automatic</option>{it.stops.map((s, i) => <option key={s.key} value={i}>{fmtTime(s.start)} {clean(s.name)}</option>)}</select></Field>
        {(d.type === 'activity_delay' || d.type === 'transport_delay') && <Field label="Delay (minutes)"><input type="number" min={1} className="input" value={d.delayMinutes ?? 45} onChange={(e) => change({ delayMinutes: Number(e.target.value) })} /></Field>}
        {d.type === 'unexpected_expense' && <Field label="Amount (₹)"><input type="number" min={0} className="input" value={d.amount ?? 400} onChange={(e) => change({ amount: Number(e.target.value) })} /></Field>}
        {d.type === 'deadline_change' && <Field label="New return deadline"><input type="time" className="input" value={d.newDeadline ?? trip.request.returnDeadline} onChange={(e) => change({ newDeadline: e.target.value })} /></Field>}
        <button className="btn self-end" disabled={busy} onClick={() => run(async () => setResult(await api('/replanning/disrupt', { itineraryId: it.id, disruption: d.type === 'deadline_change' && !d.newDeadline ? { ...d, newDeadline: trip.request.returnDeadline } : d })))}>{busy ? 'Replanning…' : 'Replan'}</button>
      </section>
      <ErrorBox message={failed} />
      {result && <section className={`card mt-4 border-l-4 ${result.feasible ? 'border-l-emerald-500' : 'border-l-red-500'}`}>
        <h2>{result.message}</h2>
        <p className="mt-1 text-sm">New return: {fmtTime(result.newReturnTime)} · {result.costDifference === 0 ? 'no change in cost' : result.costDifference > 0 ? `${rupees(result.costDifference)} extra` : `${rupees(-result.costDifference)} saved`}</p>
        <ul className="mt-2 list-disc pl-5 text-sm">{changes.length ? changes.map((c) => <li key={c}>{c}</li>) : <li>Every stop is kept as planned.</li>}</ul>
        <button className="btn mt-3" disabled={busy} onClick={() => run(async () => { const r = await api<Result>('/replanning/optimize', { itineraryId: it.id, disruption: d }); setResult(undefined); navigate(`/manage/${r.updated.id}`); })}>Accept updated plan</button>
      </section>}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div><h2 className="mb-2">Original</h2><Timeline itinerary={it} /></div>
        <div><h2 className="mb-2">Updated</h2>{result ? <><Timeline itinerary={result.updated} /><div className="mt-3"><TripMap origin={trip.request.origin} stops={result.updated.stops} legs={result.updated.legs} /></div></> : <TripMap origin={trip.request.origin} stops={it.stops} legs={it.legs} />}</div>
      </div>
    </Page>
  );
}
