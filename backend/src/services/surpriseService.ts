/** "Surprise Me" mode (blueprint section 7): varied, feasible, non-repeating themed trips. */
import type { Catalog, Category, Itinerary, TripRequest } from '../models/types';
import { objective, prepare, search } from '../engines/optimization_engine';

const THEMES: { name: string; categories: Category[]; indoorOnly?: boolean }[] = [
  { name: 'Adventure + food', categories: ['adventure', 'food'] },
  { name: 'Sightseeing + shopping', categories: ['sightseeing', 'shopping'] },
  { name: 'Movie + restaurant', categories: ['movies', 'food'] },
  { name: 'Nature + photography', categories: ['nature', 'photography'] },
  { name: 'Indoor activities + café', categories: ['gaming', 'culture', 'food'], indoorOnly: true },
];

export function surprise(cat: Catalog, request: TripRequest) {
  const used = new Set<string>();
  const ideas: { theme: string; why: string[]; itinerary: Itinerary }[] = [];
  const liked = Object.keys(request.interests);
  const themes = [...THEMES].sort((a, b) => b.categories.filter((c) => liked.includes(c)).length - a.categories.filter((c) => liked.includes(c)).length);
  for (const theme of themes) {
    const interests = Object.fromEntries(theme.categories.map((c) => [c, request.interests[c] ?? 80]));
    const p = prepare(cat, { ...request, interests });
    p.experiences = p.experiences.filter((e) => theme.categories.includes(e.category) && (!theme.indoorOnly || e.indoor) && !used.has(`${e.refType}:${e.refId}`));
    if (!p.experiences.length) continue;
    const found = search(p).feasible.filter((i) => i.experienceKeys.length);
    if (!found.length) continue;
    objective(found, p.request);
    const covered = (i: Itinerary) => new Set(i.experienceKeys.map((k) => p.experiences.find((e) => e.key === k)!.category)).size + (theme.categories.includes('food') && i.costs.food > 0 ? 1 : 0);
    const best = found.sort((a, b) => covered(b) - covered(a) || b.objective! - a.objective!)[0];
    const items = best.experienceKeys.map((k) => p.experiences.find((e) => e.key === k)!);
    items.forEach((e) => used.add(`${e.refType}:${e.refId}`));
    const gems = items.filter((e) => cat.locations.get(e.locationId)!.popularity < 40);
    const why = [
      `${theme.name}: ${items.map((e) => e.name.replace(' (Demo)', '')).join(' + ')}.`,
      `Fits ₹${request.budget} (uses ₹${best.totalCost}) and returns on time with ${best.deadline - best.returnTime} minutes spare.`,
      `${Math.round((best.travelMinutes / Math.max(1, best.returnTime - best.startTime)) * 100)}% of the outing is travel.`,
      ...(gems.length ? [`Includes a lesser-known pick: ${gems.map((e) => e.name.replace(' (Demo)', '')).join(', ')}.`] : []),
    ];
    ideas.push({ theme: theme.name, why, itinerary: { ...best, type: 'surprise', explanation: why } });
  }
  return { ideas, notices: ideas.length ? [] : ['No themed trip fits these limits. Try a higher budget or more time.'] };
}
