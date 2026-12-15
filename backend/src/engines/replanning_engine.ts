/** Dynamic replanning (blueprint section 5): keep what is done, re-optimise the remaining stops. */
import type { Catalog, Disruption, Itinerary, Leg, ScoredExperience, Stop, TripRequest } from '../models/types';
import { comboScore } from './experience_engine';
import { pickRestaurant, prepare, type Prepared } from './optimization_engine';
import { journey, orderStops, roadLeg, transportChoices, type Ctx, type Node, type Transport } from './route_engine';
import { fitWindow, fmtTime, toMinutes, weatherAt } from './time_engine';

type Item = { stop?: Stop; exp?: ScoredExperience; restaurantId?: number; locationId: number; original: boolean };
interface Tail { stops: Stop[]; legs: Leg[]; returnTime: number; cost: number; feasible: boolean; reason?: string }

const nodeFor = (cat: Catalog, id: number): Node => { const l = cat.locations.get(id)!; return { id: l.id, name: l.name, city: l.city, lat: l.lat, lng: l.lng }; };

function schedule(p: Prepared, transport: Transport, from: Node, time: number, items: Item[], deadline: number, weather?: string): Tail {
  const ctx: Ctx = { cat: p.cat, people: p.request.people, transport };
  const stops: Stop[] = [], legs: Leg[] = [];
  let at = from, now = time, cost = 0;
  const fail = (reason: string): Tail => ({ stops, legs, returnTime: now, cost, feasible: false, reason });
  for (const item of items) {
    const node = nodeFor(p.cat, item.locationId), loc = p.cat.locations.get(item.locationId)!;
    if (at.lat !== node.lat || at.lng !== node.lng) {
      const hop = roadLeg(ctx, at, node, now); legs.push(hop); now = hop.arrive; cost += hop.cost; at = node;
    }
    const s = item.stop, e = item.exp;
    const duration = s ? s.departure - s.start : e ? e.duration : 45;
    const notBefore = s ? Math.floor(s.start / 1440) * 1440 + (s.type === 'meal' ? Math.max(0, (s.start % 1440) - 60) : 0) : 0;
    const showtimes = e?.showtimes;
    const begin = s?.type === 'hotel' || s?.type === 'rest' ? Math.max(now, notBefore) : fitWindow(loc, Math.max(now, notBefore), duration, showtimes);
    if (begin === null) return fail(`${loc.name} would be closed${showtimes ? ' or the show already started' : ''} on arrival.`);
    if (weather && e && !e.indoor) return fail(`${loc.name} is outdoors and unsuitable in ${weather}.`);
    const stopCost = s ? (s.type === 'hotel' ? 0 : s.cost) : e ? e.price * p.request.people : p.restaurants.find((r) => r.id === item.restaurantId)!.averageCost * p.request.people;
    cost += stopCost;
    stops.push(s ? { ...s, arrival: now, start: begin, departure: begin + duration }
      : { type: e ? 'activity' : 'meal', key: e ? e.key : `restaurant:${item.restaurantId}`, name: e ? e.name : loc.name, category: e?.category, tier: e?.tier, locationId: loc.id, lat: loc.lat, lng: loc.lng, arrival: now, start: begin, departure: begin + duration, cost: stopCost, note: 'Replacement' });
    now = begin + duration + (e || s?.type === 'activity' ? 5 : 0);
  }
  const origin = p.origin;
  const back = at.lat === origin.lat && at.lng === origin.lng ? [] : journey(ctx, at, origin, now);
  if (!back) return fail('No return transport available.');
  legs.push(...back);
  if (back.length) { now = back[back.length - 1].arrive; cost += back.reduce((s, l) => s + l.cost, 0); }
  if (now > deadline) return fail(`Return at ${fmtTime(now)} would miss the deadline.`);
  return { stops, legs, returnTime: now, cost, feasible: true };
}

export function replan(cat: Catalog, request: TripRequest, itinerary: Itinerary, d: Disruption) {
  const original = itinerary.stops;
  const firstActivity = Math.max(0, original.findIndex((s) => s.type === 'activity'));
  let index = Math.min(Math.max(d.stopIndex ?? firstActivity, 0), Math.max(original.length - 1, 0));
  if (d.type === 'cancelled_show' && d.stopIndex === undefined) index = Math.max(0, original.findIndex((s) => s.key.startsWith('movie:')));
  if (d.type === 'restaurant_unavailable' && d.stopIndex === undefined) index = Math.max(0, original.findIndex((s) => s.key.startsWith('restaurant:')));
  const affected = original[index];
  if (d.type === 'cancelled_show' && !affected?.key.startsWith('movie:')) throw new Error('This itinerary has no movie show at that stop.');
  if (d.type === 'restaurant_unavailable' && !affected?.key.startsWith('restaurant:')) throw new Error('This itinerary has no restaurant at that stop.');

  const cut = d.type === 'activity_delay' ? index + 1 : index;
  const done = original.slice(0, cut);
  const delay = d.type === 'activity_delay' || d.type === 'transport_delay' ? d.delayMinutes ?? 45 : 0;
  const last = done[done.length - 1];
  const now = (last ? last.departure : itinerary.startTime) + delay;
  const deadline = d.type === 'deadline_change' && d.newDeadline ? (request.days - 1) * 1440 + toMinutes(d.newDeadline) : itinerary.deadline;
  const budget = request.budget - (d.type === 'unexpected_expense' ? d.amount ?? 0 : 0);

  // Money already committed: finished stops, travel so far and booked accommodation.
  const travelled = itinerary.legs.filter((l) => last && l.arrive <= last.arrival);
  const spent = done.filter((s) => s.type !== 'hotel').reduce((a, s) => a + s.cost, 0) + travelled.reduce((a, l) => a + l.cost, 0)
    + itinerary.costs.accommodation;

  const p = prepare(cat, { ...request, budget: Math.max(budget, 1), destination: itinerary.city, excludeKeys: [...(request.excludeKeys ?? []), ...original.map((s) => s.key)] });
  const all = prepare(cat, { ...request, destination: itinerary.city, excludeKeys: [] });
  const from: Node = last ? nodeFor(cat, last.locationId) : p.origin;
  const condition = d.type === 'weather_change' ? d.condition ?? 'rain' : undefined;

  const remaining: Item[] = original.slice(cut).map((s) => ({ stop: s, exp: all.experiences.find((e) => e.key === s.key), locationId: s.locationId, original: true }));
  const dropped = new Map<string, string>();
  const drop = (i: Item, why: string) => dropped.set(i.stop!.key, why);
  for (const [n, i] of remaining.entries()) {
    if (n === 0 && d.type === 'cancelled_show') drop(i, 'The show was cancelled.');
    if (n === 0 && d.type === 'restaurant_unavailable') drop(i, 'The restaurant is unavailable.');
    if (n === 0 && d.type === 'skip_activity') drop(i, 'You chose to skip it.');
    if (condition && i.exp && !i.exp.indoor) drop(i, `Outdoor activity, and the forecast is now ${condition}.`);
  }
  const usable = remaining.filter((i) => !dropped.has(i.stop!.key));
  const fixed = usable.filter((i) => i.stop!.type === 'hotel' || i.stop!.type === 'rest');
  const meals = usable.filter((i) => i.stop!.type === 'meal');
  const activities = usable.filter((i) => i.stop!.type === 'activity');

  const replacements: Item[] = p.experiences.filter((e) => !condition || e.indoor).sort((a, b) => b.score - a.score).slice(0, 14)
    .map((e) => ({ exp: e, locationId: e.locationId, original: false }));
  let mealReplacement: Item[] = [];
  if (d.type === 'restaurant_unavailable' && affected) {
    const r = pickRestaurant(p, from, affected.start, 'balanced', new Set());
    if (r) mealReplacement = [{ restaurantId: r.id, locationId: r.locationId, original: false }];
  }

  const alternativeModes = d.type === 'transport_delay' ? ['cab', 'bus', 'train'] as const : [];
  // Stay with the service and last-mile option the itinerary was built with.
  const used = new Set(itinerary.legs.map((l) => l.service));
  const choices = transportChoices(cat, itinerary.mode, itinerary.city !== request.origin.city, request.people);
  const primary = choices.find((t) => used.has(t.option.name) && used.has(t.local.name)) ?? choices.find((t) => used.has(t.option.name)) ?? choices[0];
  const transports = [primary, ...alternativeModes.flatMap((m) => transportChoices(cat, m, itinerary.city !== request.origin.city, request.people).slice(0, 1)).filter((t) => t.option.id !== primary.option.id)];

  const subsets = <T,>(list: T[]) => list.length > 8 ? [list, ...list.map((_, i) => list.filter((__, j) => j !== i)), []]
    : Array.from({ length: 1 << list.length }, (_, mask) => list.filter((__, i) => mask & (1 << i)));
  const lostActivity = remaining.some((i) => i.stop!.type === 'activity' && dropped.has(i.stop!.key));

  let best: { tail: Tail; value: number; mode: Transport } | null = null;
  for (const mode of transports) for (const kept of subsets(activities)) for (const keptMeals of subsets(meals)) {
    const missing = activities.length - kept.length + (lostActivity ? 1 : 0);
    const options: Item[][] = [[]];
    if (missing > 0) for (const r of replacements) if (!kept.some((k) => k.locationId === r.locationId)) options.push([r]);
    for (const added of options) {
      const set = [...kept, ...keptMeals, ...added, ...mealReplacement];
      const inOrder = [...set].sort((a, b) => (a.stop?.start ?? Infinity) - (b.stop?.start ?? Infinity));
      const routed = orderStops(from, set.map((i) => ({ ...cat.locations.get(i.locationId)!, i }))).map((x) => x.i);
      for (const order of [inOrder, routed]) {
        const tail = schedule(p, mode, from, now, [...fixed, ...order], deadline, condition);
        if (!tail.feasible || spent + tail.cost > budget) continue;
        const scored = [...kept, ...added].map((i) => ({ score: i.exp?.score ?? 50 }));
        // Prefer the original plan: keeping a planned stop is worth more than swapping in a new one.
        const value = comboScore(scored) + kept.length * 60 + added.length * 40 + keptMeals.length * 20 + mealReplacement.length * 20 - tail.cost / 100 - (mode === primary ? 0 : 5);
        if (!best || value > best.value) best = { tail, value, mode };
      }
    }
  }

  let tail: Tail, feasible = true, message: string;
  if (best) { tail = best.tail; message = 'Plan updated; budget and return deadline are both respected.'; }
  else { // Emergency fallback: go home now by the fastest available transport.
    const options = transportChoices(cat, 'cab', itinerary.city !== request.origin.city, request.people).concat(transports)
      .map((t) => ({ t, tail: schedule(p, t, from, now, [], Number.MAX_SAFE_INTEGER) })).filter((x) => x.tail.feasible).sort((a, b) => a.tail.returnTime - b.tail.returnTime);
    const home = options[0];
    tail = home ? home.tail : { stops: [], legs: [], returnTime: now, cost: 0, feasible: false };
    feasible = !!home && home.tail.returnTime <= deadline && spent + home.tail.cost <= budget;
    message = !home ? 'No way home could be found. Contact local transport directly.'
      : feasible ? `No activity still fits. Emergency fallback: head straight back by ${home.t.option.name}.`
      : `The trip cannot satisfy its limits any more. Fastest fallback: ${home.t.option.name}, arriving ${fmtTime(home.tail.returnTime)} for ₹${home.tail.cost}.`;
  }

  const stops = [...done, ...tail.stops];
  const legs = [...travelled, ...tail.legs];
  const totalCost = spent + tail.cost;
  const updatedKeys = new Set(stops.map((s) => s.key));
  const removed = original.filter((s) => !updatedKeys.has(s.key)).map((s) => ({ ...s, reason: dropped.get(s.key) ?? 'Dropped so the rest of the plan stays within your deadline and budget.' }));
  const originalKeys = new Set(original.map((s) => s.key));
  const added = stops.filter((s) => !originalKeys.has(s.key)).map((s) => ({ ...s, reason: 'Best replacement that is open, affordable and keeps you on time.' }));
  const retimed = tail.stops.filter((s) => originalKeys.has(s.key)).flatMap((s) => {
    const before = original.find((o) => o.key === s.key)!;
    return Math.abs(before.start - s.start) >= 5 ? [{ name: s.name, from: before.start, to: s.start, reason: delay ? `Shifted by the ${delay}-minute delay and re-routing.` : 'Re-timed after re-routing.' }] : [];
  });
  return {
    feasible, message, disruption: d, original: itinerary,
    updated: { ...itinerary, stops, legs, totalCost, costPerPerson: Math.ceil(totalCost / request.people), remainingBudget: budget - totalCost, returnTime: tail.returnTime, deadline, feasible,
      violations: feasible ? [] : [message], experienceKeys: stops.filter((s) => s.type === 'activity').map((s) => s.key) } as Itinerary,
    removed, added, retimed, costDifference: totalCost + (d.type === 'unexpected_expense' ? d.amount ?? 0 : 0) - itinerary.totalCost, newReturnTime: tail.returnTime,
    weatherNow: weatherAt(cat, itinerary.city, now),
  };
}
