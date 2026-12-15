import type { ReactNode } from 'react';
import type { Comparison, QualityBreakdown } from '../types';
import { rupees } from '../utils/format';

export const Page = ({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) => (
  <main className="mx-auto max-w-6xl px-4 py-6">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1>{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}</div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
    {children}
  </main>
);
export const ErrorBox = ({ message }: { message?: string }) => message ? <p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p> : null;
export const Loading = ({ text = 'Loading…' }: { text?: string }) => <p className="py-8 text-center text-slate-500">{text}</p>;
export const Notices = ({ items, tone = 'amber' }: { items?: string[]; tone?: 'amber' | 'red' }) => items?.length ? (
  <ul className={`mb-4 space-y-1 rounded-lg p-3 text-sm ${tone === 'red' ? 'bg-red-50 text-red-900' : 'bg-amber-50 text-amber-900'}`}>{items.map((n) => <li key={n}>{n}</li>)}</ul>
) : null;
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="block"><span className="label">{label}</span>{children}</label>;
export const Stat = ({ label, value }: { label: string; value: ReactNode }) => <div><div className="text-xs text-slate-500">{label}</div><div className="font-semibold">{value}</div></div>;

export const Bar = ({ label, value, max, text }: { label: string; value: number; max: number; text?: string }) => (
  <div className="mb-2">
    <div className="flex justify-between text-xs"><span>{label}</span><span className="font-semibold">{text ?? value}</span></div>
    <div className="mt-1 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-brand" style={{ width: `${Math.min(100, (value / (max || 1)) * 100)}%` }} /></div>
  </div>
);

const DIMENSIONS = { E: 'Preference satisfaction', B: 'Budget efficiency', T: 'Time efficiency', X: 'Experience quality', D: 'Activity diversity', R: 'Reliability' } as const;
export const QualityPanel = ({ quality }: { quality: QualityBreakdown }) => (
  <div>
    <div className="mb-3 flex items-baseline gap-2"><span className="text-3xl font-bold text-brand">{quality.total}</span><span className="chip">{quality.band}</span></div>
    {(Object.keys(DIMENSIONS) as (keyof typeof DIMENSIONS)[]).map((k) => <Bar key={k} label={DIMENSIONS[k]} value={quality[k]} max={100} />)}
  </div>
);

export const Verdict = ({ title, c }: { title: string; c: Comparison }) => (
  <div className={`card border-l-4 ${c.worthwhile ? 'border-l-emerald-500' : 'border-l-accent'}`}>
    <h2>{title}</h2>
    <p className="mt-1 text-sm font-semibold">{c.reason}</p>
    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
      {[['Current', c.current, c.remainingCurrent], ['Alternative', c.proposed, c.remainingProposed]].map(([tag, x, left]) => {
        const item = x as Comparison['current'];
        return <div key={tag as string} className="rounded-lg bg-paper p-3"><div className="label">{tag as string}</div>{item.label}<div className="mt-1 font-semibold">{rupees(item.cost)} · score {item.score}</div><div className="text-xs text-slate-500">{rupees(left as number)} left unspent</div></div>;
      })}
    </div>
    {c.opportunityCost && <p className="mt-2 text-xs text-slate-500">{c.opportunityCost}</p>}
  </div>
);
