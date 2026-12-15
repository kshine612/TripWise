/** Group preference aggregation, fairness (max-min satisfaction) and expense sharing (blueprint section 4). */
import type { Catalog, Category, FoodPref, Itinerary, Mode, ScoredExperience, TripRequest } from '../models/types';
import { comboScore, preferenceMatch, weightedScore, DEFAULT_WEIGHTS, normaliseWeights } from './experience_engine';
import { prepare, search } from './optimization_engine';

export interface Member {
  id: number; name: string; budget: number; interests: TripRequest['interests']; transport: Mode | 'any';
  food: FoodPref; dislikes: Category[]; flexibility: number;
}

export const budgetCap = (m: Member) => Math.round(m.budget * (1 + m.flexibility));

export function aggregate(members: Member[], base: TripRequest) {
  const categories = [...new Set(members.flatMap((m) => Object.keys(m.interests)))] as Category[];
  const interests = Object.fromEntries(categories.map((c) => [c, Math.round(members.reduce((s, m) => s + preferenceMatch(c, m.interests), 0) / members.length)]));
  const food: FoodPref = members.some((m) => m.food === 'jain') ? 'jain' : members.some((m) => m.food === 'veg') ? 'veg' : base.advanced.food;
  const transports = members.map((m) => m.transport).filter((t) => t !== 'any') as Mode[];
  const transport = transports.length === members.length && new Set(transports).size === 1 ? transports[0] : base.transport;
  const avoid = [...base.advanced.avoid, ...(members[0]?.dislikes ?? []).filter((d) => members.every((m) => m.dislikes.includes(d)))];
  const overlaps = categories.filter((c) => members.filter((m) => (m.interests[c] ?? 0) >= 50).length > 1);
  const conflicts: string[] = [];
  for (const c of categories) {
    const fans = members.filter((m) => (m.interests[c] ?? 0) >= 50), against = members.filter((m) => m.dislikes.includes(c));
    if (fans.length && against.length) conflicts.push(`${fans.map((m) => m.name).join(', ')} want ${c}, but ${against.map((m) => m.name).join(', ')} dislike it.`);
    else if (fans.length === 1 && members.length > 1) conflicts.push(`Only ${fans[0].name} is keen on ${c}.`);
  }
  return { interests, food, transport, avoid, overlaps, conflicts };
}

export function satisfaction(member: Member, items: ScoredExperience[], costPerPerson: number, weights: TripRequest['weights']) {
  const w = normaliseWeights(DEFAULT_WEIGHTS, weights);
  const scored = items.map((e) => ({ score: weightedScore({ ...e.features, preference: member.dislikes.includes(e.category) ? 0 : preferenceMatch(e.category, member.interests) }, w) }));
  const disliked = items.length ? items.filter((e) => member.dislikes.includes(e.category)).length / items.length : 0;
  const over = Math.max(0, costPerPerson - budgetCap(member)) / Math.max(member.budget, 1);
  return +Math.max(0, comboScore(scored) - disliked * 20 - over * 100).toFixed(1);
}

export interface MemberResult { memberId: number; name: string; satisfaction: number; share: number; budget: number; affordable: boolean; shortfall: number }
export interface GroupOption {
  key: string; label: string; itinerary: Itinerary; members: MemberResult[]; minSatisfaction: number; avgSatisfaction: number;
}

export function splitExpenses(total: number, members: { id: number }[], individual: Record<number, number> = {}) {
  const extra = Object.values(individual).reduce((a, b) => a + b, 0), shared = total - extra;
  const each = Math.floor(shared / members.length);
  let remainder = shared - each * members.length;
  return members.map((m) => {
    const s = each + (remainder-- > 0 ? 1 : 0), ind = individual[m.id] ?? 0;
    return { memberId: m.id, shared: s, individual: ind, total: s + ind };
  });
}

export function optimizeGroup(cat: Catalog, base: TripRequest, members: Member[]) {
  const agg = aggregate(members, base);
  const people = members.length;
  const request = (budget: number): TripRequest => ({ ...base, people, budget, interests: agg.interests, transport: agg.transport, advanced: { ...base.advanced, food: agg.food, avoid: agg.avoid } });
  const notices: string[] = [];
  let req = request(people * Math.min(...members.map(budgetCap)));
  let p = prepare(cat, req), found = search(p).feasible.filter((i) => i.experienceKeys.length);
  if (!found.length) {
    req = request(members.reduce((s, m) => s + budgetCap(m), 0));
    p = prepare(cat, req); found = search(p).feasible.filter((i) => i.experienceKeys.length);
    notices.push('No plan fits the smallest member budget with an equal split. The options below show who would need help.');
  }
  if (!found.length) return { feasible: false as const, aggregate: agg, options: [] as GroupOption[], suggestions: [] as string[], notices: [...notices, 'No feasible plan for this group. Increase budgets or extend the return deadline.'] };

  const unique = [...new Map(found.map((i) => [[...i.experienceKeys].sort().join('|'), i])).values()];
  const evaluate = (it: Itinerary): Omit<GroupOption, 'key' | 'label'> => {
    const items = it.experienceKeys.map((k) => p.experiences.find((e) => e.key === k)!);
    const shares = splitExpenses(it.totalCost, members);
    const results = members.map((m, i) => ({ memberId: m.id, name: m.name, satisfaction: satisfaction(m, items, shares[i].total, base.weights), share: shares[i].total,
      budget: m.budget, affordable: shares[i].total <= budgetCap(m), shortfall: Math.max(0, shares[i].total - budgetCap(m)) }));
    return { itinerary: it, members: results, minSatisfaction: Math.min(...results.map((r) => r.satisfaction)), avgSatisfaction: +(results.reduce((s, r) => s + r.satisfaction, 0) / results.length).toFixed(1) };
  };
  const all = unique.map(evaluate);
  const pick = (key: string, label: string, sort: (a: typeof all[0], b: typeof all[0]) => number, taken: string[]) => {
    const found2 = [...all].sort(sort).find((o) => !taken.includes(o.itinerary.experienceKeys.join()));
    if (!found2) return null;
    taken.push(found2.itinerary.experienceKeys.join());
    return { key, label, ...found2, itinerary: { ...found2.itinerary, type: key } };
  };
  const taken: string[] = [];
  const options = [
    pick('fairest', 'Fairest (best for the least-happy member)', (a, b) => b.minSatisfaction - a.minSatisfaction || b.avgSatisfaction - a.avgSatisfaction || a.itinerary.totalCost - b.itinerary.totalCost, taken),
    pick('average', 'Highest average satisfaction', (a, b) => b.avgSatisfaction - a.avgSatisfaction || a.itinerary.totalCost - b.itinerary.totalCost, taken),
    pick('affordable', 'Most affordable', (a, b) => a.itinerary.totalCost - b.itinerary.totalCost || b.minSatisfaction - a.minSatisfaction, taken),
  ].filter(Boolean) as GroupOption[];

  // Conflict resolution: one shared plan, then optional individual activities for whoever is least happy.
  const suggestions: string[] = [];
  const top = options[0];
  const low = [...top.members].sort((a, b) => a.satisfaction - b.satisfaction)[0];
  const lowMember = members.find((m) => m.id === low.memberId)!;
  const extra = p.experiences.filter((e) => !top.itinerary.experienceKeys.includes(e.key) && (lowMember.interests[e.category] ?? 0) >= 50 && e.price <= lowMember.budget - low.share)
    .sort((a, b) => b.score - a.score)[0];
  if (extra) suggestions.push(`Do the shared plan together, then let ${lowMember.name} add ${extra.name.replace(' (Demo)', '')} as an optional individual activity (₹${extra.price}, paid by ${lowMember.name}).`);
  if (agg.conflicts.length) suggestions.push('Alternate priorities: give each member one activity from their top category across the day or across trips.');
  for (const m of top.members.filter((x) => !x.affordable)) suggestions.push(`Budget conflict: ${m.name}'s share is ₹${m.share}, ₹${m.shortfall} over their limit. Split that amount among others or pick "Most affordable".`);
  return { feasible: true as const, aggregate: agg, options, suggestions, notices };
}
