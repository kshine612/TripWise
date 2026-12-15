import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBox, Field, Page } from '../../components/ui';
import { useAction } from '../../hooks/useAsync';
import { loadRequest } from '../../hooks/useTripRequest';
import { api } from '../../services/api';
import type { Category, Itinerary } from '../../types';
import { activityNames, duration, fmtTime, rupees } from '../../utils/format';
import { CATEGORY_LIST } from '../trip-setup/options';

interface Result { original: Itinerary | null; modified: Itinerary | null; improved: string[]; worse: string[]; activitiesAdded: string[]; activitiesRemoved: string[]; feasible: boolean; infeasibility: string[]; verdict: string }
const zero = { budgetDelta: 0, startShift: 0, deadlineShift: 0, peopleDelta: 0, transport: '', replace: '', addCategory: '', hotelUpgrade: false };

export default function Simulator() {
  const request = loadRequest();
  const [c, setC] = useState(zero);
  const [planKey, setPlanKey] = useState('balanced');
  const [result, setResult] = useState<Result>();
  const [current, setCurrent] = useState<Itinerary>();
  const { busy, error, run } = useAction();
  const payload = () => ({
    budgetDelta: c.budgetDelta || undefined, startShiftMinutes: c.startShift || undefined, deadlineShiftMinutes: c.deadlineShift || undefined, peopleDelta: c.peopleDelta || undefined,
    transport: c.transport || undefined, hotelUpgrade: c.hotelUpgrade || undefined,
    replaceActivity: c.addCategory ? { removeKey: c.replace || undefined, addCategory: c.addCategory as Category } : undefined,
  });
  const go = () => run(async () => { const r = await api<Result>('/simulations', { request, changes: payload(), planKey }); setResult(r); setCurrent(r.original ?? undefined); });
  const number = (label: string, key: 'budgetDelta' | 'startShift' | 'deadlineShift' | 'peopleDelta', step: number) => (
    <Field label={label}><input type="number" step={step} className="input" value={c[key]} onChange={(e) => setC({ ...c, [key]: Number(e.target.value) })} /></Field>
  );
  const rows: [string, (i: Itinerary) => string][] = [
    ['Total cost', (i) => rupees(i.totalCost)], ['Cost per person', (i) => rupees(i.costPerPerson)], ['Experience score', (i) => String(i.experienceScore)], ['Quality score', (i) => String(i.quality.total)],
    ['Travel time', (i) => duration(i.travelMinutes)], ['Return time', (i) => fmtTime(i.returnTime)], ['Activities', (i) => activityNames(i.stops)],
  ];
  return (
    <Page title="What-if simulator" subtitle={`Base trip: ${rupees(request.budget)}, ${request.people} people, ${request.startTime}–${request.returnDeadline}.`} actions={<Link className="btn-ghost" to="/setup">Change base trip</Link>}>
      <section className="card grid gap-3 sm:grid-cols-4">
        {number('Budget change (₹)', 'budgetDelta', 100)}{number('Start shift (minutes, − is earlier)', 'startShift', 30)}{number('Deadline shift (minutes)', 'deadlineShift', 30)}{number('Change in people', 'peopleDelta', 1)}
        <Field label="Switch transport"><select className="input" value={c.transport} onChange={(e) => setC({ ...c, transport: e.target.value })}><option value="">No change</option>{['any', 'bike', 'car', 'cab', 'bus', 'train', 'flight'].map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Replace activity"><select className="input" value={c.replace} onChange={(e) => setC({ ...c, replace: e.target.value })}><option value="">Nothing specific</option>{current?.stops.filter((s) => s.type === 'activity').map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></Field>
        <Field label="…with a category"><select className="input" value={c.addCategory} onChange={(e) => setC({ ...c, addCategory: e.target.value })}><option value="">No change</option>{CATEGORY_LIST.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Compare which plan"><select className="input" value={planKey} onChange={(e) => setPlanKey(e.target.value)}><option value="balanced">Best balanced</option><option value="cheapest">Cheapest</option><option value="best_experience">Best experience</option></select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.hotelUpgrade} onChange={(e) => setC({ ...c, hotelUpgrade: e.target.checked })} /> Upgrade to a premium hotel</label>
        <button className="btn" disabled={busy} onClick={go}>{busy ? 'Simulating…' : 'Compare'}</button>
      </section>
      <ErrorBox message={error} />
      {result && <>
        <section className="card mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr className="text-xs text-slate-500"><th className="py-1">Metric</th><th>Original</th><th>Modified</th></tr></thead>
          <tbody>{rows.map(([label, f]) => <tr key={label} className="border-t border-slate-100"><td className="py-2 font-semibold">{label}</td><td>{result.original ? f(result.original) : '—'}</td><td>{result.modified ? f(result.modified) : 'Infeasible'}</td></tr>)}</tbody>
        </table></section>
        <section className="card mt-4 text-sm">
          <h2>{result.verdict}</h2>
          <p className="mt-2"><b>Still feasible:</b> {result.feasible ? 'Yes' : `No. ${result.infeasibility.join(' ')}`}</p>
          <p><b>Improved:</b> {result.improved.join(' · ') || 'Nothing'}</p>
          <p><b>Got worse or costlier:</b> {result.worse.join(' · ') || 'Nothing'}</p>
          <p><b>Added:</b> {result.activitiesAdded.join(', ') || 'Nothing'}</p>
          <p><b>Removed:</b> {result.activitiesRemoved.join(', ') || 'Nothing'}</p>
        </section>
      </>}
    </Page>
  );
}
