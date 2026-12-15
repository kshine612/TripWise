import { loadSeedCatalog } from '../seed/load';
import type { TripRequest } from '../models/types';

export const cat = loadSeedCatalog();

/** The blueprint's first milestone: ₹2,000, two people, adventure, five hours, fixed deadline. */
export const milestone = (over: Partial<TripRequest> = {}, advanced: Partial<TripRequest['advanced']> = {}): TripRequest => ({
  origin: { name: 'Home', lat: 23.03, lng: 72.56, city: 'Ahmedabad' }, destination: null, budget: 2000, people: 2, date: '2026-12-20',
  startTime: '11:00', returnDeadline: '16:00', days: 1, interests: { adventure: 100 }, transport: 'any', accommodation: 'none', mode: 'auto',
  ...over,
  advanced: { setting: 'any', food: 'any', minComfort: 1, maxIntensity: 3, wheelchair: false, spendingStyle: 'balanced', premiumWillingness: 0.5, pace: 'normal', avoid: [], ...advanced },
});
