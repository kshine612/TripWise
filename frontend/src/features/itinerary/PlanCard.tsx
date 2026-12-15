import { Link } from 'react-router-dom';
import { Stat } from '../../components/ui';
import type { SavedItinerary } from '../../types';
import { activityNames, clean, duration, fmtTime, rupees } from '../../utils/format';

export function PlanCard({ label, it, highlight }: { label: string; it: SavedItinerary; highlight?: boolean }) {
  const places = (type: string) => it.stops.filter((s) => s.type === type).map((s) => clean(s.name)).join(', ');
  return (
    <article className={`card flex flex-col ${highlight ? 'ring-2 ring-brand' : ''}`}>
      <div className="flex items-center justify-between"><span className="chip">{label}</span><span className="text-xs text-slate-500">{it.quality.band}</span></div>
      <h2 className="mt-2">{activityNames(it.stops)}</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Total" value={rupees(it.totalCost)} /><Stat label="Per person" value={rupees(it.costPerPerson)} />
        <Stat label="Experience score" value={`${it.experienceScore}/100`} /><Stat label="Trip Quality" value={`${it.quality.total}/100`} />
        <Stat label="Travel time" value={duration(it.travelMinutes)} /><Stat label="Back by" value={fmtTime(it.returnTime)} />
        <Stat label="Remaining budget" value={rupees(it.remainingBudget)} /><Stat label="Transport" value={[...new Set(it.legs.map((l) => l.service))].join(', ')} />
      </div>
      {places('meal') && <p className="mt-3 text-xs"><b>Food:</b> {places('meal')}</p>}
      {places('hotel') && <p className="text-xs"><b>Hotel:</b> {places('hotel')}</p>}
      <ul className="mt-3 flex-1 list-disc space-y-1 pl-4 text-sm text-slate-700">{it.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
      <div className="mt-4 flex gap-2"><Link className="btn" to={`/itinerary/${it.id}`}>Itinerary and map</Link><Link className="btn-ghost" to={`/manage/${it.id}`}>Run trip</Link></div>
    </article>
  );
}
