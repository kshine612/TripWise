import { useState } from 'react';
import { ErrorBox, Notices, Page } from '../components/ui';
import { PlanCard } from '../features/itinerary/PlanCard';
import { TripForm } from '../features/trip-setup/TripForm';
import { useAction } from '../hooks/useAsync';
import { useTripRequest } from '../hooks/useTripRequest';
import { api } from '../services/api';
import type { SavedItinerary } from '../types';

export default function Surprise() {
  const [request, update] = useTripRequest();
  const [result, setResult] = useState<{ ideas: { theme: string; itinerary: SavedItinerary }[]; notices: string[] }>();
  const { busy, error, run } = useAction();
  return (
    <Page title="Surprise Me" subtitle="Starting point, budget, time, people and interests are enough."
      actions={<button className="btn" disabled={busy} onClick={() => run(async () => setResult(await api('/planner/surprise', request)))}>{busy ? 'Thinking…' : 'Surprise me'}</button>}>
      <TripForm request={request} onChange={update} />
      <ErrorBox message={error} />
      {result && <div className="mt-5"><Notices items={result.notices} />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{result.ideas.map((i) => <PlanCard key={i.theme} label={i.theme} it={i.itinerary} />)}</div></div>}
    </Page>
  );
}
