/** Manual planner: user picks, TripWise recalculates and suggests (blueprint module 3). */
import type { Catalog, Mode, ScoredExperience, TripRequest } from '../models/types';
import { bestCombination, comboScore, compareUpgrade, valuePer100 } from '../engines/experience_engine';
import { build, prepare } from '../engines/optimization_engine';

export interface Selections { experienceKeys: string[]; hotelId?: number; transportMode?: Mode; restaurantIds?: number[] }

export function manualPlan(cat: Catalog, request: TripRequest, sel: Selections) {
  const r: TripRequest = { ...request, excludeKeys: [], accommodation: sel.hotelId ? 'required' : request.accommodation, transport: sel.transportMode ?? request.transport };
  const p = prepare(cat, { ...r, budget: Number.MAX_SAFE_INTEGER, advanced: { ...r.advanced, avoid: [] } });
  p.request = r;
  const problems: string[] = [];
  const items: ScoredExperience[] = [];
  for (const key of sel.experienceKeys) {
    const e = p.experiences.find((x) => x.key === key);
    if (!e) problems.push(`Selection ${key} is not available for these trip settings (closed, too far, or restricted).`);
    else if (items.some((x) => x.refType === e.refType && x.refId === e.refId)) problems.push(`${e.name} is selected twice.`);
    else items.push(e);
  }
  const hotel = sel.hotelId ? p.hotels.find((h) => h.id === sel.hotelId) : undefined;
  if (sel.hotelId && !hotel) problems.push('The selected hotel does not meet your comfort or accessibility requirements.');
  for (const id of sel.restaurantIds ?? []) if (!p.restaurants.some((x) => x.id === id)) problems.push('A selected restaurant does not match your food or accessibility requirements.');
  const restaurantIds = (sel.restaurantIds ?? []).filter((id) => p.restaurants.some((x) => x.id === id));

  const transport = p.transports[0];
  const built = transport ? build(p, { items, transport, style: 'balanced', hotel, restaurantIds }) : null;
  if (!transport) problems.push('No transport of that type is available for this route.');
  if (built && !built.ok) problems.push(built.reason);
  const itinerary = built ? built.itinerary ?? null : null;
  if (itinerary) { itinerary.type = 'manual'; if (problems.length) { itinerary.feasible = false; itinerary.violations = problems; itinerary.quality.band = 'Infeasible'; } }

  // Intelligent suggestions for the current selection (activity spend only).
  const suggestions: { kind: string; title: string; experienceKeys: string[]; comparison: ReturnType<typeof compareUpgrade> }[] = [];
  const similar: { forKey: string; options: { key: string; name: string; price: number; score: number; valuePer100: number }[] }[] = [];
  if (items.length) {
    const spend = items.reduce((s, e) => s + e.price * r.people, 0), score = comboScore(items);
    const current = { label: 'your selection', cost: spend, score };
    const other = itinerary ? itinerary.totalCost - itinerary.costs.activities : 0;
    const activityBudget = r.budget - other;
    const names = (list: ScoredExperience[]) => list.map((e) => e.name.replace(' (Demo)', '')).join(' + ');
    const pool = p.experiences.filter((e) => e.price * r.people <= r.budget);
    const offer = (kind: string, cap: number) => {
      const found = bestCombination(pool, Math.floor(cap / r.people), items.length);
      if (!found) return;
      const keys = found.items.map((e) => e.key);
      if (keys.sort().join() === items.map((e) => e.key).sort().join() || suggestions.some((s) => [...s.experienceKeys].sort().join() === keys.join())) return;
      const cost = found.cost * r.people;
      if (kind === 'cheaper' && cost >= spend) return;
      if (kind !== 'cheaper' && found.score <= score) return;
      suggestions.push({ kind, title: names(found.items), experienceKeys: keys, comparison: compareUpgrade(current, { label: names(found.items), cost, score: found.score }, activityBudget, r.advanced.premiumWillingness) });
    };
    offer('same_budget', Math.min(spend, activityBudget));
    offer('upgrade', Math.min(spend + 500, activityBudget));
    offer('best', activityBudget);
    offer('cheaper', spend * 0.7);
    for (const e of items) similar.push({ forKey: e.key, options: p.experiences.filter((x) => x.category === e.category && x.key !== e.key).sort((a, b) => b.score - a.score).slice(0, 4)
      .map((x) => ({ key: x.key, name: x.name, price: x.price * r.people, score: x.score, valuePer100: valuePer100(x.score, x.price * r.people) })) });
  }
  return { itinerary, problems, remainingBudget: itinerary ? itinerary.remainingBudget : r.budget, suggestions, similar };
}
