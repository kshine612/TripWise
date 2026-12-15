import { Link } from 'react-router-dom';
import { ErrorBox, Page } from '../components/ui';
import { useAction, useLoad } from '../hooks/useAsync';
import { api } from '../services/api';
import type { Trip } from '../types';
import { rupees } from '../utils/format';

export default function Landing() {
  const { data: trips, error, reload } = useLoad(() => api<Trip[]>('/trips'), []);
  const del = useAction();
  return (
    <Page title="Not just where to go. What is worth it." subtitle="TripWise plans around your budget, deadline and preferences, and tells you whether spending more is worthwhile.">
      <div className="grid gap-4 sm:grid-cols-3">
        {[['/setup', 'Create a trip', 'Automatic or manual planning with three compared alternatives.'], ['/surprise', 'Surprise Me', 'Not sure what to do? Get varied ideas that fit your limits.'], ['/group', 'Plan with a group', 'Invite friends, balance preferences and split costs.']].map(([to, title, text]) => (
          <Link key={to} to={to} className="card hover:border-brand"><h2>{title}</h2><p className="mt-1 text-sm text-slate-600">{text}</p></Link>
        ))}
      </div>
      <h2 className="mb-3 mt-8">Saved trips</h2>
      <ErrorBox message={error || del.error} />
      <div className="space-y-2">
        {trips?.length === 0 && <p className="text-sm text-slate-500">No trips yet. Create your first one above.</p>}
        {trips?.map((t) => (
          <div key={t.id} className="card flex flex-wrap items-center justify-between gap-2 py-3">
            <div><b>{t.request.destination ?? t.request.origin.city}</b> · {t.request.date} · {rupees(t.budget)} · {t.request.people} people <span className="chip ml-2">{t.status}</span></div>
            <div className="flex gap-2">
              <Link className="btn-ghost" to={t.status === 'group' ? `/group/${t.code}` : `/plans/${t.id}`}>Open</Link>
              <button className="btn-ghost text-red-700" onClick={() => { if (window.confirm('Delete this trip?')) void del.run(async () => { await api(`/trips/${t.id}`, undefined, 'DELETE'); await reload(); }); }}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </Page>
  );
}
