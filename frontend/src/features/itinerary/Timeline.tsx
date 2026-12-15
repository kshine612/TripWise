import type { Itinerary, Leg, Stop } from '../../types';
import { clean, duration, fmtTime, rupees } from '../../utils/format';

/** Stops and journey legs merged in time order. */
export function Timeline({ itinerary }: { itinerary: Itinerary }) {
  type Row = { at: number; leg?: Leg; stop?: Stop };
  const rows: Row[] = [...itinerary.legs.map((leg) => ({ at: leg.depart, leg })), ...itinerary.stops.map((stop) => ({ at: stop.start, stop }))].sort((a, b) => a.at - b.at);
  return (
    <ol className="space-y-2">
      {rows.map(({ leg, stop }, i) => stop ? (
        <li key={i} className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="w-24 shrink-0 text-sm font-semibold text-brand">{fmtTime(stop.start)}</div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{clean(stop.name)}</div>
            <div className="text-xs text-slate-500">{stop.type}{stop.category ? ` · ${stop.category}` : ''} · until {fmtTime(stop.departure)}{stop.note ? ` · ${stop.note}` : ''}</div>
          </div>
          <div className="text-sm font-semibold">{stop.cost ? rupees(stop.cost) : 'Free'}</div>
        </li>
      ) : (
        <li key={i} className="flex gap-3 px-3 text-xs text-slate-500">
          <div className="w-24 shrink-0">{fmtTime(leg!.depart)}</div>
          <div className="flex-1">↓ {leg!.service}: {clean(leg!.from)} → {clean(leg!.to)} · {leg!.distanceKm} km · {duration(leg!.arrive - leg!.depart)}{leg!.waitMin ? ` (${duration(leg!.waitMin)} waiting)` : ''}</div>
          <div>{leg!.cost ? rupees(leg!.cost) : ''}</div>
        </li>
      ))}
      <li className="px-3 text-sm font-semibold">Back at {fmtTime(itinerary.returnTime)} · deadline {fmtTime(itinerary.deadline)}</li>
    </ol>
  );
}
