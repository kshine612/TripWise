import { useState, type FormEvent } from 'react';
import { ErrorBox, Field } from '../components/ui';
import { useAction } from '../hooks/useAsync';
import { useAuth } from '../services/auth';

export default function Login() {
  const { login, register } = useAuth();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const { busy, error, run } = useAction();
  const submit = (e: FormEvent) => { e.preventDefault(); void run(() => (creating ? register(form.name, form.email, form.password) : login(form.email, form.password))); };
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-1 text-center text-3xl"><span className="text-brand">Trip</span><span className="text-accent">Wise</span></h1>
      <p className="mb-6 text-center text-sm text-slate-600">Value-driven trip planning. All places and prices are demo data.</p>
      <form className="card space-y-3" onSubmit={submit}>
        <h2>{creating ? 'Create your account' : 'Sign in'}</h2>
        {creating && <Field label="Name"><input className="input" autoComplete="name" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>}
        <Field label="Email"><input className="input" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label={creating ? 'Password (at least 8 characters)' : 'Password'}><input className="input" type="password" autoComplete={creating ? 'new-password' : 'current-password'} required minLength={creating ? 8 : 1} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <ErrorBox message={error} />
        <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="w-full cursor-pointer text-sm text-brand underline" onClick={() => setCreating(!creating)}>{creating ? 'I already have an account' : 'New here? Create an account'}</button>
      </form>
    </main>
  );
}
