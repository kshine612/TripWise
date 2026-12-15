import { useLoad } from '../../hooks/useAsync';
import { api } from '../../services/api';
import { CATEGORY_LIST, type City } from './options';
import { PickerMap } from '../map/TripMap';
import { Field } from '../../components/ui';
import type { Advanced, Category, TripRequest } from '../../types';

const EXPERIENCE_WEIGHTS = [['preference', 'Preference match', 30], ['quality', 'Quality', 20], ['uniqueness', 'Uniqueness', 15], ['group', 'Group fit', 15], ['duration', 'Duration', 10], ['convenience', 'Convenience', 10]] as const;
const QUALITY_WEIGHTS = [['E', 'Preferences', 30], ['B', 'Budget', 20], ['T', 'Time', 15], ['X', 'Quality', 15], ['D', 'Diversity', 10], ['R', 'Reliability', 10]] as const;

export function TripForm({ request, onChange }: { request: TripRequest; onChange: (p: Partial<TripRequest>) => void }) {
  const { data: cities, error } = useLoad(() => api<City[]>('/cities'), []);
  const a = request.advanced;
  const adv = (p: Partial<Advanced>) => onChange({ advanced: { ...a, ...p } });
  const toggle = (c: Category) => { const next = { ...request.interests }; if (next[c]) delete next[c]; else next[c] = 100; onChange({ interests: next }); };
  const num = (v: string) => Number(v);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card space-y-3">
        <h2>Where and when</h2>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starting city"><select className="input" value={request.origin.city} onChange={(e) => { const c = cities?.find((x) => x.name === e.target.value); if (c) onChange({ origin: { name: `${c.name} centre`, lat: c.lat, lng: c.lng, city: c.name } }); }}>
            {(cities ?? [{ name: request.origin.city }]).map((c) => <option key={c.name}>{c.name}</option>)}</select></Field>
          <Field label="Starting address or name"><input className="input" value={request.origin.name} onChange={(e) => onChange({ origin: { ...request.origin, name: e.target.value } })} /></Field>
        </div>
        <PickerMap value={request.origin} onPick={(lat, lng) => onChange({ origin: { ...request.origin, lat, lng, name: 'Selected point' } })} />
        <p className="text-xs text-slate-500">Click the map to set the exact starting point.</p>
        <Field label="Destination"><select className="input" value={request.destination ?? ''} onChange={(e) => onChange({ destination: e.target.value || null })}>
          <option value="">Discover places near the start</option>
          {cities?.filter((c) => c.name !== request.origin.city).map((c) => <option key={c.name}>{c.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Trip date"><input type="date" className="input" value={request.date} onChange={(e) => onChange({ date: e.target.value })} /></Field>
          <Field label="Start time"><input type="time" className="input" value={request.startTime} onChange={(e) => onChange({ startTime: e.target.value })} /></Field>
          <Field label="Return by"><input type="time" className="input" value={request.returnDeadline} onChange={(e) => onChange({ returnDeadline: e.target.value })} /></Field>
          <Field label="Days"><input type="number" min={1} max={4} className="input" value={request.days} onChange={(e) => onChange({ days: num(e.target.value) })} /></Field>
        </div>
      </section>
      <section className="card space-y-3">
        <h2>Budget and preferences</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Total budget (₹)"><input type="number" min={1} className="input" value={request.budget} onChange={(e) => onChange({ budget: num(e.target.value) })} /></Field>
          <Field label="People"><input type="number" min={1} max={20} className="input" value={request.people} onChange={(e) => onChange({ people: num(e.target.value) })} /></Field>
          <Field label="Transport"><select className="input" value={request.transport} onChange={(e) => onChange({ transport: e.target.value as TripRequest['transport'] })}>
            {['any', 'bike', 'car', 'cab', 'bus', 'train', 'flight'].map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="Accommodation"><select className="input" value={request.accommodation} onChange={(e) => onChange({ accommodation: e.target.value as TripRequest['accommodation'] })}>
            <option value="none">Not required</option><option value="optional">Optional</option><option value="required">Required</option></select></Field>
        </div>
        <div><span className="label">Interests</span>
          <div className="flex flex-wrap gap-2">{CATEGORY_LIST.map((c) => <button type="button" key={c} aria-pressed={!!request.interests[c]} onClick={() => toggle(c)} className={`rounded-full border px-3 py-1 text-sm capitalize ${request.interests[c] ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white'}`}>{c}</button>)}</div>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-brand">Advanced preferences</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Max travel distance (km)"><input type="number" min={1} className="input" placeholder="No limit" value={a.maxDistanceKm ?? ''} onChange={(e) => adv({ maxDistanceKm: e.target.value ? num(e.target.value) : undefined })} /></Field>
            <Field label="Indoor / outdoor"><select className="input" value={a.setting} onChange={(e) => adv({ setting: e.target.value as Advanced['setting'] })}><option>any</option><option>indoor</option><option>outdoor</option></select></Field>
            <Field label="Food type"><select className="input" value={a.food} onChange={(e) => adv({ food: e.target.value as Advanced['food'] })}><option>any</option><option>veg</option><option>jain</option><option>nonveg</option></select></Field>
            <Field label="Minimum comfort (hotel stars)"><input type="number" min={1} max={5} className="input" value={a.minComfort} onChange={(e) => adv({ minComfort: num(e.target.value) })} /></Field>
            <Field label="Activity intensity (max)"><select className="input" value={a.maxIntensity} onChange={(e) => adv({ maxIntensity: num(e.target.value) as 1 | 2 | 3 })}><option value={1}>Low</option><option value={2}>Medium</option><option value={3}>High</option></select></Field>
            <Field label="Spending style"><select className="input" value={a.spendingStyle} onChange={(e) => adv({ spendingStyle: e.target.value as Advanced['spendingStyle'] })}><option>frugal</option><option>balanced</option><option>premium</option></select></Field>
            <Field label="Pace"><select className="input" value={a.pace} onChange={(e) => adv({ pace: e.target.value as Advanced['pace'] })}><option>relaxed</option><option>normal</option><option>packed</option></select></Field>
            <Field label={`Pay extra for better: ${Math.round(a.premiumWillingness * 100)}%`}><input type="range" min={0} max={1} step={0.05} className="w-full" value={a.premiumWillingness} onChange={(e) => adv({ premiumWillingness: num(e.target.value) })} /></Field>
            {([['weights', 'What matters in an experience', EXPERIENCE_WEIGHTS], ['qualityWeights', 'Trip Quality Score weights', QUALITY_WEIGHTS]] as const).map(([field, title, defaults]) => (
              <fieldset key={field} className="col-span-2"><legend className="label">{title} (relative weights)</legend>
                <div className="grid grid-cols-3 gap-2">{defaults.map(([key, label, value]) => <Field key={key} label={label}><input type="number" min={0} max={100} className="input" value={(request[field] as Record<string, number> | undefined)?.[key] !== undefined ? Math.round((request[field] as Record<string, number>)[key] * 100) : value}
                  onChange={(e) => onChange({ [field]: { ...Object.fromEntries(defaults.map(([k, , v]) => [k, v / 100])), ...(request[field] as object), [key]: num(e.target.value) / 100 } })} /></Field>)}</div></fieldset>))}
            <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={a.wheelchair} onChange={(e) => adv({ wheelchair: e.target.checked })} /> Wheelchair-accessible places only</label>
            <div className="col-span-2"><span className="label">Activities to avoid</span>
              <div className="flex flex-wrap gap-2">{CATEGORY_LIST.map((c) => <label key={c} className="flex items-center gap-1 text-sm capitalize"><input type="checkbox" checked={a.avoid.includes(c)} onChange={() => adv({ avoid: a.avoid.includes(c) ? a.avoid.filter((x) => x !== c) : [...a.avoid, c] })} />{c}</label>)}</div>
            </div>
          </div>
        </details>
      </section>
    </div>
  );
}
