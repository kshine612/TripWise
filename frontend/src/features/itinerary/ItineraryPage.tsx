import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bar, ErrorBox, Loading, Notices, Page, QualityPanel, Stat } from '../../components/ui';
import { useAction, useLoad } from '../../hooks/useAsync';
import { api } from '../../services/api';
import type { SavedItinerary, Trip } from '../../types';
import { activityNames, duration, rupees } from '../../utils/format';
import { TripMap } from '../map/TripMap';
import { Timeline } from './Timeline';

export default function ItineraryPage() {
  const { id } = useParams();
  const { data, error } = useLoad(async () => { const it = await api<SavedItinerary>(`/itineraries/${id}`); return { it, trip: await api<Trip>(`/trips/${it.tripId}`) }; }, [id]);
  const rate = useAction(); const [rated, setRated] = useState(0);
  if (!data) return <Page title="Itinerary">{error ? <ErrorBox message={error} /> : <Loading />}</Page>;
  const { it, trip } = data;
  return (
    <Page title={activityNames(it.stops)} subtitle="Demo data: prices, times and availability are not real quotes."
      actions={<><Link className="btn-ghost" to={`/plans/${it.tripId}`}>All plans</Link><Link className="btn-ghost" to={`/manual?from=${it.id}`}>Edit</Link><Link className="btn" to={`/manage/${it.id}`}>Run this trip</Link></>}>
      <Notices items={it.violations} tone="red" />
      <div className="card mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <Stat label="Total" value={rupees(it.totalCost)} /><Stat label="Per person" value={rupees(it.costPerPerson)} /><Stat label="Remaining" value={rupees(it.remainingBudget)} />
        <Stat label="Travel" value={duration(it.travelMinutes)} /><Stat label="Carbon estimate" value={`${it.carbonKg} kg CO₂`} /><Stat label="Fatigue" value={`${it.fatigue}/100`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <TripMap origin={trip.request.origin} stops={it.stops} legs={it.legs} />
          <Timeline itinerary={it} />
        </div>
        <div className="space-y-4">
          <section className="card"><h2 className="mb-2">Trip Quality Score</h2><QualityPanel quality={it.quality} /></section>
          <section className="card"><h2 className="mb-2">Expenses</h2>{Object.entries(it.costs).map(([k, v]) => <Bar key={k} label={k} value={v} max={it.totalCost} text={rupees(v)} />)}</section>
          <section className="card"><h2>Why this plan</h2><ul className="mt-2 list-disc space-y-1 pl-4 text-sm">{it.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
            <div className="mt-3 text-sm">Rate this recommendation: {[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} stars`} className="cursor-pointer px-0.5 text-lg text-accent" onClick={() => rate.run(async () => { await api(`/itineraries/${it.id}/feedback`, { rating: n }); setRated(n); })}>{n <= rated ? '★' : '☆'}</button>)}</div>
            <ErrorBox message={rate.error} />
          </section>
        </div>
      </div>
    </Page>
  );
}
