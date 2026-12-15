import { useState } from 'react';
import type { TripRequest } from '../types';

const inAWeek = () => new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
export const defaultRequest = (): TripRequest => ({
  origin: { name: 'Home', lat: 23.03, lng: 72.56, city: 'Ahmedabad' }, destination: null, budget: 2000, people: 2, date: inAWeek(),
  startTime: '11:00', returnDeadline: '16:00', days: 1, interests: { adventure: 100 }, transport: 'any', accommodation: 'none', mode: 'auto',
  advanced: { setting: 'any', food: 'any', minComfort: 1, maxIntensity: 3, wheelchair: false, spendingStyle: 'balanced', premiumWillingness: 0.5, pace: 'normal', avoid: [] },
});
const KEY = 'tripwise.request';
export const loadRequest = (): TripRequest => {
  try { const saved = localStorage.getItem(KEY); if (saved) return { ...defaultRequest(), ...JSON.parse(saved) }; } catch { /* storage unavailable */ }
  return defaultRequest();
};
export function useTripRequest() {
  const [request, set] = useState(loadRequest);
  const update = (patch: Partial<TripRequest>) => set((r) => {
    const next = { ...r, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });
  return [request, update] as const;
}
