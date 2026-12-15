import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorBox, Field, Loading, Notices, Page, Stat, Verdict } from '../../components/ui';
import { useAction, useLoad } from '../../hooks/useAsync';
import { loadRequest } from '../../hooks/useTripRequest';
import { api } from '../../services/api';
import type { Comparison, Experience, Itinerary, Location, SavedItinerary, Trip } from '../../types';
import { clean, fmtTime, rupees } from '../../utils/format';
import { TripMap } from '../map/TripMap';
import { Timeline } from '../itinerary/Timeline';

interface Result {
  itinerary: SavedItinerary | Itinerary | null; problems: string[]; remainingBudget: number;
  suggestions: { kind: string; title: string; experienceKeys: string[]; comparison: Comparison }[];
  similar: { forKey: string; options: { key: string; name: string; price: number; score: number }[] }[];
}
interface Sel { experienceKeys: string[]; hotelId?: number; transportMode?: string; restaurantIds: number[] }
const TITLES: Record<string, string> = { same_budget: 'Better use of the same money', upgrade: 'Spend ₹500 more', best: 'Best your budget allows', cheaper: 'A cheaper combination' };

export default function Manual() {
  const [params] = useSearchParams();
  const from = params.get('from');
  const navigate = useNavigate();
  const { data, error } = useLoad(async () => {
    const existing = from ? await api<SavedItinerary>(`/itineraries/${from}`) : null;
    const request = existing ? (await api<Trip>(`/trips/${existing.tripId}`)).request : loadRequest();
    const city = encodeURIComponent(request.destination ?? request.origin.city);
    const [experiences, hotels, restaurants] = await Promise.all([
      api<Experience[]>(`/experiences?city=${city}`),
      api<{ id: number; roomPrice: number; comfort: number; location: Location }[]>(`/hotels?city=${city}`),
      api<{ id: number; averageCost: number; cuisine: string; location: Location }[]>(`/restaurants?city=${city}`),
    ]);
    return { request, existing, experiences, hotels, restaurants };
  }, [from]);
  const [sel, setSel] = useState<Sel>({ experienceKeys: [], restaurantIds: [] });
  const [result, setResult] = useState<Result>();
  const [filter, setFilter] = useState('');
  const calc = useAction(); const save = useAction();
  const latest = useRef(0);

  useEffect(() => {
    const e = data?.existing;
    if (e) setSel({ experienceKeys: e.experienceKeys, hotelId: e.hotelId, transportMode: e.mode, restaurantIds: e.stops.filter((s) => s.key.startsWith('restaurant:')).map((s) => Number(s.key.split(':')[1])) });
  }, [data]);
  // Every selection recalculates the whole remaining trip.
  useEffect(() => {
    if (!data) return;
    const n = ++latest.current;
    void calc.run(async () => { const r = await api<Result>('/planner/manual', { request: data.request, selections: sel }); if (n === latest.current) setResult(r); });
  }, [data, sel]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <Page title="Manual planner">{error ? <ErrorBox message={error} /> : <Loading />}</Page>;
  const { request, experiences, hotels, restaurants } = data;
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const it = result?.itinerary;
  return (
    <Page title={from ? 'Edit itinerary' : 'Manual planner'} subtitle={`${rupees(request.budget)} · ${request.people} people · ${request.startTime}–${request.returnDeadline}`} actions={<Link className="btn-ghost" to="/setup">Change trip inputs</Link>}>
      <div className="card sticky top-0 z-10 mb-4 grid grid-cols-2 gap-3 shadow-sm sm:grid-cols-5">
        <Stat label="Total so far" value={rupees(it?.totalCost ?? 0)} /><Stat label="Remaining" value={<span className={(result?.remainingBudget ?? 0) < 0 ? 'text-red-700' : ''}>{rupees(result?.remainingBudget ?? request.budget)}</span>} />
        <Stat label="Back at" value={it ? fmtTime(it.returnTime) : '—'} /><Stat label="Quality" value={it ? `${it.quality.total} · ${it.quality.band}` : '—'} />
        <button className="btn" disabled={!it || !!result?.problems.length || calc.busy || save.busy} onClick={() => save.run(async () => {
          if (from) { await api(`/itineraries/${from}`, sel, 'PUT'); navigate(`/itinerary/${from}`); return; }
          const r = await api<Result>('/planner/manual', { request, selections: sel, save: true });
          navigate(`/itinerary/${(r.itinerary as SavedItinerary).id}`);
        })}>{calc.busy ? 'Recalculating…' : 'Save itinerary'}</button>
      </div>
      <ErrorBox message={calc.error || save.error} />
      <Notices items={result?.problems} tone="red" />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-4">
          <section className="card space-y-3">
            <Field label="1. Hotel"><select className="input" value={sel.hotelId ?? ''} onChange={(e) => setSel({ ...sel, hotelId: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">{request.accommodation === 'required' ? 'Pick one for me' : 'No hotel chosen'}</option>
              {hotels.map((h) => <option key={h.id} value={h.id}>{clean(h.location.name)} · {h.comfort}★ · {rupees(h.roomPrice)}/room</option>)}</select></Field>
            <Field label="2. Transport"><select className="input" value={sel.transportMode ?? ''} onChange={(e) => setSel({ ...sel, transportMode: e.target.value || undefined })}>
              <option value="">As in trip setup</option>{['bike', 'car', 'cab', 'bus', 'train', 'flight'].map((m) => <option key={m}>{m}</option>)}</select></Field>
          </section>
          <section className="card">
            <h2>3. Activities</h2>
            <input className="input my-2" placeholder="Search by name or category" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <ul className="max-h-80 divide-y divide-slate-100 overflow-auto text-sm">{experiences.filter((x) => `${x.name} ${x.category}`.toLowerCase().includes(filter.toLowerCase())).map((x) => (
              <li key={x.key}><label className="flex cursor-pointer items-center gap-2 py-1.5"><input type="checkbox" checked={sel.experienceKeys.includes(x.key)} onChange={() => setSel({ ...sel, experienceKeys: toggle(sel.experienceKeys, x.key) })} />
                <span className="flex-1">{clean(x.name)}{x.showtimes ? ` · ${fmtTime(x.showtimes[0])}` : ''} <span className="text-xs text-slate-500">{x.category}</span></span><b>{rupees(x.price)}</b></label></li>))}</ul>
          </section>
          <section className="card">
            <h2>4. Restaurants and food breaks</h2>
            <ul className="mt-2 max-h-52 overflow-auto text-sm">{restaurants.map((r) => (
              <li key={r.id}><label className="flex cursor-pointer items-center gap-2 py-1"><input type="checkbox" checked={sel.restaurantIds.includes(r.id)} onChange={() => setSel({ ...sel, restaurantIds: toggle(sel.restaurantIds, r.id) })} />
                <span className="flex-1">{clean(r.location.name)} <span className="text-xs text-slate-500">{r.cuisine}</span></span><b>{rupees(r.averageCost)}</b></label></li>))}</ul>
          </section>
        </div>
        <div className="space-y-4">
          {result?.suggestions.map((s) => (
            <div key={s.kind}><Verdict title={`${TITLES[s.kind]}: ${s.title}`} c={s.comparison} />
              <button className="btn-ghost mt-1" onClick={() => setSel({ ...sel, experienceKeys: s.experienceKeys })}>Accept</button>
              <button className="btn-ghost ml-2 mt-1" onClick={() => setResult({ ...result, suggestions: result.suggestions.filter((x) => x !== s) })}>Keep my selection</button></div>))}
          {result?.similar.map((s) => (
            <section key={s.forKey} className="card text-sm"><b>Similar to {clean(experiences.find((x) => x.key === s.forKey)?.name ?? '')}</b>
              <ul>{s.options.map((o) => <li key={o.key} className="flex justify-between gap-2 py-1"><span>{clean(o.name)} · score {o.score} · {rupees(o.price)}</span>
                <button className="cursor-pointer font-semibold text-brand" onClick={() => setSel({ ...sel, experienceKeys: sel.experienceKeys.map((k) => (k === s.forKey ? o.key : k)) })}>Swap</button></li>)}</ul></section>))}
          {it && <><h2>5. Review</h2><TripMap origin={request.origin} stops={it.stops} legs={it.legs} /><Timeline itinerary={it} /></>}
        </div>
      </div>
    </Page>
  );
}
