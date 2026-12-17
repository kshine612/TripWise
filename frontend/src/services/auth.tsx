import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, onUnauthorized } from './api';

export interface User { id: number; name: string; email: string }
interface Auth { user: User | null; loading: boolean; login: (email: string, password: string) => Promise<void>; register: (name: string, email: string, password: string) => Promise<void>; logout: () => Promise<void> }
const Ctx = createContext<Auth>(null!);
export const useAuth = () => useContext(Ctx);

const forget = () => { try { localStorage.removeItem('tripwise.request'); } catch { /* storage unavailable */ } };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api<User>('/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setLoading(false));
    return onUnauthorized(() => setUser(null)); // session expired while using the app
  }, []);
  const value: Auth = {
    user, loading,
    login: async (email, password) => { forget(); setUser(await api<User>('/auth/login', { email, password })); },
    register: async (name, email, password) => { forget(); setUser(await api<User>('/auth/register', { name, email, password })); },
    logout: async () => { await api('/auth/logout', {}).catch(() => undefined); forget(); setUser(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
