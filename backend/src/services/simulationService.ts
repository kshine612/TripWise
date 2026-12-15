/** What-if simulator (blueprint section 6). */
import type { Catalog, Category, Itinerary, Mode, TripRequest } from '../models/types';
import { compareUpgrade } from '../engines/experience_engine';
import { plan } from '../engines/optimization_engine';
import { toMinutes } from '../engines/time_engine';

export interface Changes {
  budgetDelta?: number; startShiftMinutes?: number; deadlineShiftMinutes?: number; peopleDelta?: number; transport?: Mode | 'any';
  replaceActivity?: { removeKey?: string; addCategory: Category }; hotelUpgrade?: boolean;
}

const hhmm = (m: number) => { const x = Math.max(0, Math.min(1439, m)); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

export function applyChanges(r: TripRequest, c: Changes, original?: Itinerary): TripRequest {
  const next: TripRequest = structuredClone(r);
  next.budget = Math.max(1, r.budget + (c.budgetDelta ?? 0));
  next.people = Math.max(1, r.people + (c.peopleDelta ?? 0));
  next.startTime = hhmm(toMinutes(r.startTime) + (c.startShiftMinutes ?? 0));
  next.returnDeadline = hhmm(toMinutes(r.returnDeadline) + (c.deadlineShiftMinutes ?? 0));
  if (c.transport) next.transport = c.transport;
  if (c.hotelUpgrade) {
    next.accommodation = 'required';
    const current = original?.hotelId;
    next.advanced.minComfort = Math.min(5, Math.max(r.advanced.minComfort, 2) + 1);
    if (current) next.excludeKeys = [...(next.excludeKeys ?? []), `hotel:${current}`];
  }
  if (c.replaceActivity) {
    const { removeKey, addCategory } = c.replaceActivity;
    if (removeKey) next.excludeKeys = [...(next.excludeKeys ?? []), removeKey];
    next.interests = { ...next.interests, [addCategory]: 100 };
    const removed = removeKey?.startsWith('movie:') ? 'movies' as const : undefined;
    if (removed && removed !== addCategory) next.interests.movies = 0;
  }
  return next;
}

export function simulate(cat: Catalog, request: TripRequest, changes: Changes, planKey = 'balanced') {
  const pick = (r: ReturnType<typeof plan>) => (r.plans.find((p) => p.key === planKey) ?? r.plans[r.plans.length - 1])?.itinerary;
  const before = plan(cat, request), original = pick(before);
  const nextRequest = applyChanges(request, changes, original);
  const after = plan(cat, nextRequest), modified = pick(after);
  const names = (i?: Itinerary) => i?.stops.filter((s) => s.type === 'activity' || s.type === 'hotel').map((s) => s.name) ?? [];
  const improved: string[] = [], worse: string[] = [];
  let worthIt: ReturnType<typeof compareUpgrade> | null = null;
  if (original && modified) {
    const delta = (label: string, a: number, b: number, lowerIsBetter: boolean, unit: (n: number) => string) => {
      const diff = +(b - a).toFixed(1); if (!diff) return;
      (diff < 0 === lowerIsBetter ? improved : worse).push(`${label} ${diff > 0 ? 'up' : 'down'} by ${unit(Math.abs(diff))}`);
    };
    delta('Total cost', original.totalCost, modified.totalCost, true, (n) => `₹${n}`);
    delta('Cost per person', original.costPerPerson, modified.costPerPerson, true, (n) => `₹${n}`);
    delta('Experience score', original.experienceScore, modified.experienceScore, false, (n) => `${n} points`);
    delta('Travel time', original.travelMinutes, modified.travelMinutes, true, (n) => `${n} minutes`);
    delta('Quality score', original.quality.total, modified.quality.total, false, (n) => `${n} points`);
    worthIt = compareUpgrade({ label: 'the original plan', cost: original.totalCost, score: original.experienceScore }, { label: 'the modified plan', cost: modified.totalCost, score: modified.experienceScore }, nextRequest.budget, request.advanced.premiumWillingness);
  }
  const a = names(original), b = names(modified);
  return {
    changes, request: nextRequest, original: original ?? null, modified: modified ?? null, improved, worse,
    activitiesAdded: b.filter((x) => !a.includes(x)), activitiesRemoved: a.filter((x) => !b.includes(x)),
    feasible: !!modified, infeasibility: after.infeasibility, verdict: worthIt?.reason ?? (modified ? 'No original plan to compare against.' : 'The change makes the trip infeasible.'), worthIt,
  };
}
