/** Signature feature: Experience Value Engine (blueprint section 3). */
import type { Catalog, Category, Experience, ScoredExperience, TripRequest, Weights } from '../models/types';
import { crowdLevel, tripWindow, weatherAt } from './time_engine';
import { haversine } from './route_engine';

export const DEFAULT_WEIGHTS: Weights = { preference: 0.3, quality: 0.2, uniqueness: 0.15, group: 0.15, duration: 0.1, convenience: 0.1 };

export function normaliseWeights<T extends object>(defaults: T, custom?: Partial<T>): T {
  const merged = { ...defaults, ...custom } as Record<string, number>;
  const sum = Object.values(merged).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(merged).map(([k, v]) => [k, sum ? v / sum : 0])) as T;
}

/** E = Σ wᵢ·sᵢ */
export const weightedScore = (features: Weights, weights: Weights) =>
  (Object.keys(weights) as (keyof Weights)[]).reduce((s, k) => s + weights[k] * features[k], 0);

/** All bookable options in a city: activity tiers, movie shows and attractions. */
export function experiencesIn(cat: Catalog, city: string): Experience[] {
  const name = (id: number) => cat.locations.get(id)!.name;
  const inCity = (id: number) => cat.locations.get(id)!.city === city;
  const out: Experience[] = [];
  for (const a of cat.activities.filter((x) => inCity(x.locationId))) {
    const base = { refType: 'activity' as const, refId: a.id, locationId: a.locationId, category: a.category, intensity: a.intensity, groupSuitability: a.groupSuitability, indoor: a.indoor };
    out.push({ ...base, key: `activity:${a.id}:base`, tier: 'base', name: name(a.locationId), price: a.price, duration: a.duration, quality: a.quality, uniqueness: a.uniqueness });
    if (a.premiumPrice) out.push({ ...base, key: `activity:${a.id}:premium`, tier: 'premium', name: `${name(a.locationId)} — Premium`, price: a.premiumPrice, duration: a.duration + 30, quality: Math.min(98, a.quality + 12), uniqueness: Math.min(98, a.uniqueness + 12) });
  }
  for (const s of cat.shows.filter((x) => inCity(x.locationId))) {
    out.push({ key: `movie:${s.id}:base`, refType: 'movie', refId: s.id, locationId: s.locationId, name: `${s.movie} at ${name(s.locationId)}`, category: 'movies', tier: 'base', price: s.ticketPrice, duration: s.duration, quality: s.quality, uniqueness: 40, intensity: 1, groupSuitability: 82, indoor: true, showtimes: [s.showtime] });
  }
  for (const a of cat.attractions.filter((x) => inCity(x.locationId))) {
    out.push({ key: `attraction:${a.id}:base`, refType: 'attraction', refId: a.id, locationId: a.locationId, name: name(a.locationId), category: a.category, tier: 'base', price: a.entryFee, duration: a.duration, quality: a.quality, uniqueness: a.uniqueness, intensity: a.category === 'nature' ? 2 : 1, groupSuitability: 78, indoor: a.indoor });
  }
  return out;
}

export function preferenceMatch(category: Category, interests: TripRequest['interests']) {
  if (!Object.keys(interests).length) return 70;
  return interests[category] ?? 25;
}

export interface ScoreContext { cat: Catalog; request: TripRequest; near: { lat: number; lng: number } }

export function scoreExperience(e: Experience, { cat, request, near }: ScoreContext): ScoredExperience {
  const loc = cat.locations.get(e.locationId)!, { start } = tripWindow(request);
  let preference = preferenceMatch(e.category, request.interests);
  if (request.advanced.setting !== 'any' && (request.advanced.setting === 'indoor') !== e.indoor) preference *= 0.6;
  const badWeather = !e.indoor && weatherAt(cat, loc.city, start + 120) !== 'clear';
  const features: Weights = {
    preference,
    quality: e.quality,
    uniqueness: e.uniqueness,
    group: request.people >= 4 ? e.groupSuitability : Math.round((e.groupSuitability + 80) / 2),
    duration: Math.min(100, Math.round((e.duration / 120) * 100)),
    convenience: Math.max(0, Math.round(100 - haversine(near, loc) * 4 - (crowdLevel(cat, loc.id, start + 120) - 1) * 10 - (badWeather ? 20 : 0))),
  };
  const score = weightedScore(features, normaliseWeights(DEFAULT_WEIGHTS, request.weights));
  return { ...e, features, score: +score.toFixed(2) };
}

/** Value efficiency V = E / C, expressed per ₹100. Free experiences are treated as ₹50 to stay finite. */
export const valuePer100 = (score: number, cost: number) => +((score / Math.max(cost, 50)) * 100).toFixed(2);

const EXTRA_BONUS = 3; // each additional experience in a combination adds this many points

/** Score of a combination: mean experience score plus a small bonus per extra experience (max 100). */
export function comboScore(items: { score: number }[]) {
  if (!items.length) return 0;
  return +Math.min(100, items.reduce((s, i) => s + i.score, 0) / items.length + EXTRA_BONUS * (items.length - 1)).toFixed(1);
}

export interface Priced { key: string; refId: number; refType: string; score: number; price: number }

/**
 * Knapsack / dynamic programming: best combination of at most `maxItems` experiences within `budget`
 * (per person). Tiers of the same activity are mutually exclusive. For each item count the DP maximises
 * total score (which maximises the mean), then the best count wins; ties go to the cheaper combination.
 */
export function bestCombination<T extends Priced>(items: T[], budget: number, maxItems: number) {
  if (budget < 0) return null;
  const groups = new Map<string, T[]>();
  for (const i of items) { const g = `${i.refType}:${i.refId}`; groups.set(g, [...(groups.get(g) ?? []), i]); }
  type State = { sum: number; cost: number; picks: T[] };
  const dp: Map<number, State>[] = Array.from({ length: maxItems + 1 }, () => new Map());
  dp[0].set(0, { sum: 0, cost: 0, picks: [] });
  for (const options of groups.values()) {
    for (let k = maxItems - 1; k >= 0; k--) {
      for (const state of [...dp[k].values()]) for (const o of options) {
        const cost = state.cost + o.price;
        if (cost > budget) continue;
        const cur = dp[k + 1].get(cost);
        if (!cur || state.sum + o.score > cur.sum) dp[k + 1].set(cost, { sum: state.sum + o.score, cost, picks: [...state.picks, o] });
      }
    }
  }
  let best: { items: T[]; cost: number; score: number } | null = null;
  for (let k = 1; k <= maxItems; k++) for (const s of dp[k].values()) {
    const score = comboScore(s.picks);
    if (!best || score > best.score || (score === best.score && s.cost < best.cost)) best = { items: s.picks, cost: s.cost, score };
  }
  return best;
}

/** Points of experience gained per extra ₹100 that justify paying more. */
export const worthThreshold = (premiumWillingness: number) => +(1 + 4 * (1 - premiumWillingness)).toFixed(2);

export interface ComboSummary { label: string; cost: number; score: number }

/** Incremental value = (E_new − E_old) / (C_new − C_old), with opportunity cost and a verdict. */
export function compareUpgrade(current: ComboSummary, proposed: ComboSummary, budget: number, premiumWillingness = 0.5) {
  const extraCost = Math.round(proposed.cost - current.cost);
  const extraScore = +(proposed.score - current.score).toFixed(1);
  const affordable = proposed.cost <= budget;
  const per100 = extraCost > 0 ? +((extraScore / extraCost) * 100).toFixed(2) : null;
  const threshold = worthThreshold(premiumWillingness);
  const worthwhile = affordable && extraScore > 0 && (per100 === null || per100 >= threshold);
  const rupees = `₹${Math.abs(extraCost)}`;
  let reason: string;
  if (!affordable) reason = `${proposed.label} costs ₹${proposed.cost}, which is over the ₹${budget} available.`;
  else if (extraScore <= 0) reason = `Not worth it: ${proposed.label} ${extraCost > 0 ? `costs ${rupees} more` : `saves ${rupees}`} but scores ${Math.abs(extraScore)} points ${extraScore === 0 ? 'no higher' : 'lower'} for your preferences.`;
  else if (extraCost <= 0) reason = `${proposed.label} scores ${extraScore} points higher and ${extraCost < 0 ? `saves ${rupees}` : 'costs no more'}.`;
  else if (worthwhile) reason = `Worth it: ${rupees} more buys ${extraScore} more experience points (${per100} per ₹100, meeting your ${threshold} threshold).`;
  else reason = `Not worth it: ${rupees} more buys only ${extraScore} points (${per100} per ₹100, below your ${threshold} threshold).`;
  return { current, proposed, extraCost, extraScore, incrementalPer100: per100, threshold, affordable, worthwhile,
    opportunityCost: extraCost > 0 ? `The extra ${rupees} can no longer be spent on anything else.` : null,
    remainingCurrent: Math.round(budget - current.cost), remainingProposed: Math.round(budget - proposed.cost), reason };
}
