const BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

type Listener = () => void;
const listeners = new Set<Listener>();
export const onUnauthorized = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export async function api<T>(path: string, body?: unknown, method?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, { method: method ?? (body ? 'POST' : 'GET'), headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the TripWise server. Is the backend running?');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
  if (res.status === 401 && !path.startsWith('/auth/')) listeners.forEach((fn) => fn());
  if (!res.ok) throw new Error([data.error, ...(data.details ?? []).map((d: { path?: string; message?: string } | string) => typeof d === 'string' ? d : `${d.path}: ${d.message}`)].join(' · '));
  return data as T;
}
