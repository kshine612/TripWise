import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bar, ErrorBox, Field, Loading, Notices, Page } from '../../components/ui';
import { useAction, useLoad } from '../../hooks/useAsync';
import { loadRequest } from '../../hooks/useTripRequest';
import { api } from '../../services/api';
import type { Category, GroupOption, Member, SavedItinerary, TripRequest } from '../../types';
import { activityNames, rupees } from '../../utils/format';
import { CATEGORY_LIST } from '../trip-setup/options';

interface View { id: number; code: string; request: TripRequest; members: (Member & { role: string })[]; options: (SavedItinerary & { votes: number })[] }
interface Result { feasible: boolean; options: GroupOption[]; suggestions: string[]; notices: string[]; aggregate: { overlaps: Category[]; conflicts: string[] } }
const emptyMember = { name: '', budget: 1500, interests: {} as Partial<Record<Category, number>>, transport: 'any', food: 'any', dislikes: [] as Category[], flexibility: 0 };

export default function Group() {
  const { code } = useParams();
  const navigate = useNavigate();
  return code ? <GroupDetail code={code} /> : <Start onDone={(c) => navigate(`/group/${c}`)} />;
}

function Start({ onDone }: { onDone: (code: string) => void }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  return (
    <Page title="Group planning" subtitle="One person creates the trip and shares the code. Everyone adds their own budget and preferences.">
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="card"><h2>Create a group</h2><p className="my-2 text-sm text-slate-600">Uses the inputs from <Link className="text-brand underline" to="/setup">Trip setup</Link> (date, timings, destination).</p>
          <button className="btn" disabled={busy} onClick={() => run(async () => onDone((await api<View>('/groups', { request: loadRequest() })).code))}>Create group</button></section>
        <section className="card"><h2>Join with a trip code</h2><div className="mt-2 flex gap-2"><input className="input" value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="e.g. 4F9A1C2B" />
          <button className="btn" disabled={!code || busy} onClick={() => run(async () => onDone((await api<View>(`/groups/${encodeURIComponent(code)}`)).code))}>Join</button></div></section>
      </div>
      <ErrorBox message={error} />
    </Page>
  );
}

function GroupDetail({ code }: { code: string }) {
  const { data: group, error, reload } = useLoad(() => api<View>(`/groups/${code}`), [code]);
  const [form, setForm] = useState(emptyMember);
  const [editing, setEditing] = useState<number | null>(null);
  const [voter, setVoter] = useState<number>();
  const [result, setResult] = useState<Result>();
  const [shares, setShares] = useState<{ optionId: number; total: number; shares: { memberId: number; name: string; total: number; shared: number; individual: number; overBudgetBy: number }[] }>();
  const act = useAction();
  if (!group) return <Page title="Group">{error ? <ErrorBox message={error} /> : <Loading />}</Page>;
  const flip = (list: Category[], c: Category) => (list.includes(c) ? list.filter((x) => x !== c) : [...list, c]);
  const submit = () => act.run(async () => {
    if (editing) await api(`/groups/${group.id}/preferences`, { memberId: editing, preferences: form }, 'PUT');
    else await api(`/groups/${group.id}/members`, form);
    setForm(emptyMember); setEditing(null); setResult(undefined); await reload();
  });
  const voterId = voter ?? group.members[0]?.id;
  const resultFor = (type: string) => result?.options.find((o) => o.key === type);
  return (
    <Page title={`Group trip · code ${group.code}`} subtitle={`${group.request.destination ?? group.request.origin.city} · ${group.request.date} · ${group.request.startTime}–${group.request.returnDeadline}`}
      actions={<button className="btn" disabled={group.members.length < 2 || act.busy} onClick={() => act.run(async () => { setResult(await api(`/groups/${group.id}/optimize`, {})); setShares(undefined); await reload(); })}>{act.busy ? 'Working…' : 'Find the fairest plan'}</button>}>
      <ErrorBox message={act.error} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card"><h2>Members</h2>
          {group.members.length === 0 && <p className="mt-2 text-sm text-slate-500">Add at least two members.</p>}
          <ul className="mt-2 divide-y divide-slate-100 text-sm">{group.members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2"><span><b>{m.name}</b> · {rupees(m.budget)} · likes {Object.keys(m.interests).join(', ') || 'anything'}{m.dislikes.length ? ` · dislikes ${m.dislikes.join(', ')}` : ''}</span>
              <button className="btn-ghost" onClick={() => { const { id, role: _r, ...rest } = m; setEditing(id); setForm(rest); }}>Edit</button></li>))}</ul>
        </section>
        <section className="card space-y-3"><h2>{editing ? 'Edit member' : 'Join this trip'}</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Personal budget (₹)"><input type="number" className="input" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} /></Field>
            <Field label="Preferred transport"><select className="input" value={form.transport} onChange={(e) => setForm({ ...form, transport: e.target.value })}>{['any', 'bike', 'car', 'cab', 'bus', 'train', 'flight'].map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Food"><select className="input" value={form.food} onChange={(e) => setForm({ ...form, food: e.target.value })}>{['any', 'veg', 'jain', 'nonveg'].map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label={`Spending flexibility: +${Math.round(form.flexibility * 100)}%`}><input type="range" min={0} max={0.5} step={0.05} className="w-full" value={form.flexibility} onChange={(e) => setForm({ ...form, flexibility: Number(e.target.value) })} /></Field>
          </div>
          {(['interests', 'dislikes'] as const).map((kind) => <div key={kind}><span className="label capitalize">{kind}</span><div className="flex flex-wrap gap-x-3 gap-y-1">{CATEGORY_LIST.map((c) => (
            <label key={c} className="flex items-center gap-1 text-sm capitalize"><input type="checkbox" checked={kind === 'interests' ? !!form.interests[c] : form.dislikes.includes(c)}
              onChange={() => { if (kind === 'dislikes') return setForm({ ...form, dislikes: flip(form.dislikes, c) }); const next = { ...form.interests }; if (next[c]) delete next[c]; else next[c] = 100; setForm({ ...form, interests: next }); }} />{c}</label>))}</div></div>)}
          <button className="btn" disabled={!form.name || act.busy} onClick={submit}>{editing ? 'Save changes' : 'Add member'}</button>
        </section>
      </div>
      {result && <div className="mt-4"><Notices items={result.notices} />
        <section className="card mb-4 text-sm"><h2>Where you agree and differ</h2><p className="mt-1">Shared interests: {result.aggregate.overlaps.join(', ') || 'none'}</p>
          <ul className="list-disc pl-4">{[...result.aggregate.conflicts, ...result.suggestions].map((c) => <li key={c}>{c}</li>)}</ul></section></div>}
      {group.options.length > 0 && <>
        <div className="my-3 flex items-center gap-2 text-sm">Voting as <select className="input w-auto" value={voterId} onChange={(e) => setVoter(Number(e.target.value))}>{group.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
        <div className="grid gap-4 md:grid-cols-3">{group.options.map((o) => (
          <article key={o.id} className="card"><span className="chip">{resultFor(o.type)?.label ?? o.type}</span><h2 className="mt-2">{activityNames(o.stops)}</h2>
            <p className="my-2 text-sm">{rupees(o.totalCost)} total · {rupees(o.costPerPerson)} each · quality {o.quality.total}</p>
            {resultFor(o.type)?.members.map((m) => <Bar key={m.memberId} label={`${m.name}${m.affordable ? '' : ` · ₹${m.shortfall} over budget`}`} value={m.satisfaction} max={100} />)}
            <p className="text-sm font-semibold">{o.votes} vote(s)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn" disabled={!voterId} onClick={() => act.run(async () => { await api(`/groups/${group.id}/vote`, { memberId: voterId, optionId: o.id }); await reload(); })}>Vote</button>
              <button className="btn-ghost" onClick={() => act.run(async () => setShares(await api(`/groups/${group.id}/expenses?optionId=${o.id}`)))}>Split costs</button>
              <Link className="btn-ghost" to={`/itinerary/${o.id}`}>View</Link>
            </div></article>))}</div></>}
      {shares && <section className="card mt-4"><h2>Expense split · {rupees(shares.total)}</h2><table className="mt-2 w-full text-left text-sm"><thead><tr className="text-xs text-slate-500"><th>Member</th><th>Shared</th><th>Individual</th><th>Total</th><th>Over budget</th></tr></thead>
        <tbody>{shares.shares.map((s) => <tr key={s.memberId} className="border-t border-slate-100"><td className="py-1">{s.name}</td><td>{rupees(s.shared)}</td><td><input type="number" min={0} aria-label={`Individual cost for ${s.name}`} className="input w-28" key={`${shares.optionId}:${s.memberId}`} defaultValue={s.individual}
          onBlur={(e) => { const amount = Math.round(Number(e.target.value)); if (amount === s.individual || amount < 0) return; void act.run(async () => { await api(`/groups/${group.id}/preferences`, { individualCost: { optionId: shares.optionId, memberId: s.memberId, amount } }, 'PUT'); setShares(await api(`/groups/${group.id}/expenses?optionId=${shares.optionId}`)); }); }} /></td><td>{rupees(s.total)}</td><td>{s.overBudgetBy ? rupees(s.overBudgetBy) : '—'}</td></tr>)}</tbody></table><p className="mt-2 text-xs text-slate-500">The plan cost is shared equally. Enter anything a member pays alone under Individual.</p></section>}
    </Page>
  );
}
