/**
 * Full-journey optimizer (blueprint section 13): candidate filtering -> evaluation -> combination generation
 * -> route ordering -> time-window validation -> budget validation -> Pareto / weighted ranking -> explanation.
 */
import type { Catalog, Costs, Hotel, Itinerary, Leg, Location, Mode, Restaurant, ScoredExperience, Stop, TripRequest } from '../models/types';
import { hotelCost, totalCost } from './budget_engine';
import { compareUpgrade, comboScore, experiencesIn, scoreExperience, valuePer100 } from './experience_engine';
import { qualityScore } from './quality_engine';
import { haversine, journey, orderStops, roadLeg, transportChoices, type Ctx, type Node, type Transport } from './route_engine';
import { crowdLevel, fitWindow, fmtTime, openAtSomePoint, tripWindow, weatherAt } from './time_engine';

export type Style = 'cheap' | 'best' | 'balanced';
const PACE = { relaxed: { perDay: 2, buffer: 20 }, normal: { perDay: 3, buffer: 10 }, packed: { perDay: 4, buffer: 5 } };
const MEALS = [{ name: 'Breakfast', from: 450, to: 630 }, { name: 'Lunch', from: 720, to: 900 }, { name: 'Dinner', from: 1140, to: 1320 }];
const DAY_START = 540, DAY_END = 1290;

export interface Prepared {
  cat: Catalog; request: TripRequest; city: string; intercity: boolean; origin: Node;
  experiences: ScoredExperience[]; restaurants: Restaurant[]; hotels: Hotel[]; nights: number; transports: Transport[];
  notices: string[];
}

const nodeOf = (l: Location): Node => ({ id: l.id, name: l.name, city: l.city, lat: l.lat, lng: l.lng });

/** Step 1 + 2: remove anything that breaks a hard constraint, score what is left. */
export function prepare(cat: Catalog, request: TripRequest): Prepared {
  const a = request.advanced, notices: string[] = [];
  const city = request.destination ?? request.origin.city;
  const intercity = city !== request.origin.city;
  const origin: Node = { name: request.origin.name, city: request.origin.city, lat: request.origin.lat, lng: request.origin.lng };
  const { start, deadline } = tripWindow(request);
  const all = [...cat.locations.values()].filter((l) => l.city === city);
  const centre = intercity ? { lat: all.reduce((s, l) => s + l.lat, 0) / (all.length || 1), lng: all.reduce((s, l) => s + l.lng, 0) / (all.length || 1) } : origin;
  const allowed = (l: Location) => (!a.wheelchair || l.wheelchair) && (!a.maxDistanceKm || haversine(centre, l) <= a.maxDistanceKm);
  if (a.maxDistanceKm && intercity && haversine(origin, centre) > a.maxDistanceKm) notices.push(`${city} is farther than your maximum travel distance of ${a.maxDistanceKm} km.`);

  const experiences = a.maxDistanceKm && intercity && haversine(origin, centre) > a.maxDistanceKm ? [] : experiencesIn(cat, city)
    .filter((e) => {
      const l = cat.locations.get(e.locationId)!;
      return allowed(l) && !a.avoid.includes(e.category) && e.intensity <= a.maxIntensity && !request.excludeKeys?.includes(e.key)
        && e.price * request.people <= request.budget && openAtSomePoint(l, e, start, deadline, request.days);
    })
    .map((e) => scoreExperience(e, { cat, request, near: centre }));

  const wanted = Object.keys(request.interests);
  if (wanted.length && experiences.length && !experiences.some((e) => wanted.includes(e.category))) {
    notices.push(`No ${wanted.join(' / ')} experiences fit your constraints, so other categories are suggested instead.`);
  }

  const restaurants = cat.restaurants.filter((r) => allowed(cat.locations.get(r.locationId)!) && cat.locations.get(r.locationId)!.city === city
    && (a.food === 'any' || r.foodTypes.includes(a.food)) && !request.excludeKeys?.includes(`restaurant:${r.id}`));

  const nights = request.accommodation === 'none' ? 0 : request.accommodation === 'required' ? Math.max(1, request.days - 1) : request.days - 1;
  const hotels = nights ? cat.hotels.filter((h) => { const l = cat.locations.get(h.locationId)!; return l.city === city && h.comfort >= a.minComfort && allowed(l) && !request.excludeKeys?.includes(`hotel:${h.id}`); }) : [];
  if (request.accommodation === 'none' && request.days > 1) notices.push('This is a multi-day trip with accommodation set to "not required", so no hotel cost is included.');

  const modes: Mode[] = request.transport !== 'any' ? [request.transport] : intercity ? ['bus', 'train', 'cab', 'flight'] : ['cab', 'bus', 'train'];
  const transports = modes.flatMap((m) => transportChoices(cat, m, intercity, request.people));
  return { cat, request, city, intercity, origin, experiences, restaurants, hotels, nights, transports, notices };
}

export function pickRestaurant(p: Prepared, near: { lat: number; lng: number }, at: number, style: Style, used: Set<number>) {
  const open = p.restaurants.filter((r) => !used.has(r.id) && fitWindow(p.cat.locations.get(r.locationId)!, at, 45) === at);
  const dist = (r: Restaurant) => haversine(near, p.cat.locations.get(r.locationId)!);
  const cap = p.request.advanced.spendingStyle === 'frugal' ? 200 : p.request.advanced.spendingStyle === 'premium' ? 9999 : 350;
  const rank = {
    cheap: (r: Restaurant) => r.averageCost + dist(r) * 25,
    balanced: (r: Restaurant) => -(r.quality - r.averageCost / 12 - dist(r) * 3 - (r.averageCost > cap ? 30 : 0)),
    best: (r: Restaurant) => -(r.quality - dist(r) * 2),
  }[style];
  return open.sort((x, y) => rank(x) - rank(y))[0];
}

export function pickHotel(p: Prepared, style: Style): Hotel | undefined {
  const value = (h: Hotel) => ({ cheap: hotelCost(h, p.request.people, p.nights), best: -h.quality * 1e6 + h.roomPrice,
    balanced: hotelCost(h, p.request.people, p.nights) - h.quality * p.request.people * p.nights * 40 })[style];
  const affordable = p.hotels.filter((h) => hotelCost(h, p.request.people, p.nights) <= p.request.budget * (style === 'best' ? 0.6 : 0.5));
  return [...(affordable.length ? affordable : p.hotels)].sort((a, b) => value(a) - value(b))[0];
}

export interface Plan { items: ScoredExperience[]; transport: Transport; style: Style; hotel?: Hotel; skipMeals?: boolean; restaurantIds?: number[] }
export type Built = { ok: true; itinerary: Itinerary } | { ok: false; reason: string; itinerary?: Itinerary };

const permutations = <T,>(list: T[]): T[][] => list.length <= 1 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));

/** Route-optimised order first; if opening hours or showtimes break it, try the other orders. */
export function build(p: Prepared, plan: Plan, fixedOrder = false): Built {
  const first = buildOrdered(p, plan, fixedOrder);
  const timing = (b: Built) => !b.ok && /closed|no show|deadline|No .* service/.test(b.reason);
  const windowed = plan.items.some((e) => e.showtimes || p.cat.locations.get(e.locationId)!.closes < 1440);
  if (fixedOrder || !timing(first) || !windowed || plan.items.length < 2 || plan.items.length > 4) return first;
  for (const items of permutations(plan.items)) {
    const next = buildOrdered(p, { ...plan, items }, true);
    if (next.ok) return next;
  }
  return first;
}

/** Steps 4-6: turn an ordered combination into a timed, costed itinerary and check every hard constraint. */
function buildOrdered(p: Prepared, plan: Plan, fixedOrder: boolean): Built {
  const { cat, request } = p, { transport, style, items } = plan;
  const ctx: Ctx = { cat, people: request.people, transport };
  const pace = PACE[request.advanced.pace];
  const { start, deadline } = tripWindow(request);
  const hotel = p.nights ? plan.hotel ?? pickHotel(p, style) : undefined;
  if (p.nights && !hotel) return { ok: false, reason: 'No hotel matches your comfort, accessibility and distance requirements.' };

  const legs: Leg[] = [], stops: Stop[] = [], violations: string[] = [];
  const costs: Costs = { accommodation: 0, transport: 0, food: 0, activities: 0, other: 0 };
  const hotelNode = hotel ? nodeOf(cat.locations.get(hotel.locationId)!) : undefined;
  let at: Node = p.origin, now = start, lastIntense = false;
  const eaten = new Set<string>(), usedRestaurants = new Set<number>();

  const travel = (to: Node): boolean => {
    if (at.lat === to.lat && at.lng === to.lng) return true;
    const found = at.city === to.city ? [roadLeg(ctx, at, to, now)] : journey(ctx, at, to, now);
    if (!found) return false;
    legs.push(...found); now = found[found.length - 1].arrive; at = to; return true;
  };
  const addStop = (s: Omit<Stop, 'lat' | 'lng' | 'locationId' | 'name'> & { locationId: number; name?: string }) => {
    const l = cat.locations.get(s.locationId)!;
    stops.push({ ...s, name: s.name ?? l.name, lat: l.lat, lng: l.lng });
  };

  const meals = (before: number, willWait = false) => {
    if (plan.skipMeals) return;
    for (const m of MEALS) {
      const day = Math.floor(now / 1440) * 1440, key = `${day}:${m.name}`;
      if (eaten.has(key) || now - day >= m.to - 30 || before - day <= m.from) continue;
      const free = m.name === 'Breakfast' && hotel?.mealInclusions.includes('breakfast') && at === hotelNode;
      const when = Math.max(now, day + m.from);
      if (!willWait && when - now > 90) continue; // evenings in multi-day trips have free time
      if (free) { eaten.add(key); addStop({ type: 'meal', key: `hotel-breakfast:${day}`, name: 'Breakfast at hotel (included)', locationId: hotel!.locationId, arrival: when, start: when, departure: when + 30, cost: 0 }); now = when + 30; continue; }
      const r = pickRestaurant(plan.restaurantIds ? { ...p, restaurants: p.restaurants.filter((x) => plan.restaurantIds!.includes(x.id)) } : p, at, when, style, usedRestaurants);
      if (!r) continue;
      eaten.add(key); usedRestaurants.add(r.id);
      if (!travel(nodeOf(cat.locations.get(r.locationId)!))) continue;
      const arrival = now, begin = Math.max(arrival, day + m.from);
      const cost = r.averageCost * request.people;
      costs.food += cost;
      addStop({ type: 'meal', key: `restaurant:${r.id}`, locationId: r.locationId, arrival, start: begin, departure: begin + 45, cost, note: `${m.name} · ${r.cuisine}` });
      now = begin + 45;
    }
  };

  // Outbound (intercity), then check in.
  const firstTarget = hotelNode ?? (items[0] ? nodeOf(cat.locations.get(items[0].locationId)!) : p.origin);
  if (p.intercity && !travel(firstTarget)) return { ok: false, reason: `No ${transport.mode} service from ${p.origin.city} to ${p.city}.` };
  if (hotel) {
    if (!travel(hotelNode!)) return { ok: false, reason: `No ${transport.mode} route to the hotel.` };
    costs.accommodation = hotelCost(hotel, request.people, p.nights);
    addStop({ type: 'hotel', key: `hotel:${hotel.id}`, locationId: hotel.locationId, arrival: now, start: now, departure: now + 20, cost: costs.accommodation, note: `${p.nights} night(s), ${Math.ceil(request.people / hotel.capacity)} room(s)` });
    now += 20;
  }

  const ordered = fixedOrder ? items : orderStops(at, items.map((e) => ({ ...cat.locations.get(e.locationId)!, e }))).map((x) => x.e);
  const queue = [...ordered];
  let day = Math.floor(now / 1440), today = 0;
  while (queue.length) {
    const e = queue[0], loc = cat.locations.get(e.locationId)!, node = nodeOf(loc);
    const snapshot = { at, now, legs: legs.length, stops: stops.length, food: costs.food, eaten: new Set(eaten), used: new Set(usedRestaurants) };
    const hop = roadLeg(ctx, at, node, now);
    const probe = fitWindow(loc, hop.arrive, e.duration, e.showtimes);
    meals(probe ?? hop.arrive);
    if (!travel(node)) return { ok: false, reason: `No ${transport.mode} route to ${e.name}.` };
    const startFor = (at_: number) => fitWindow(loc, at_ + (e.showtimes ? 0 : (crowdLevel(cat, loc.id, at_) - 1) * 5), e.duration, e.showtimes);
    let arrival = now, begin = startFor(arrival);
    // A meal must never make you miss a show or closing time: drop it and go straight there.
    if (probe !== null && stops.length > snapshot.stops && (begin === null || (e.showtimes && begin !== probe))) {
      at = snapshot.at; now = snapshot.now; legs.length = snapshot.legs; stops.length = snapshot.stops; costs.food = snapshot.food;
      eaten.clear(); snapshot.eaten.forEach((k) => eaten.add(k)); usedRestaurants.clear(); snapshot.used.forEach((k) => usedRestaurants.add(k));
      travel(node); arrival = now; begin = startFor(arrival);
    }
    // Spread activities evenly over the days of a multi-day trip.
    const dayCap = day < request.days - 1 ? Math.min(pace.perDay, Math.ceil(items.length / request.days)) : pace.perDay;
    const tooLate = begin === null || (request.days > 1 && begin + e.duration > day * 1440 + DAY_END) || today >= dayCap;
    if (tooLate) {
      if (day >= request.days - 1) {
        if (begin === null) return { ok: false, reason: `${e.name} is closed or has no show by the time you can arrive.` };
        if (today >= pace.perDay) return { ok: false, reason: `More activities than a ${request.advanced.pace} pace allows.` };
      }
      if (day < request.days - 1) { // end the day and continue tomorrow
        at = snapshot.at; now = snapshot.now; legs.length = snapshot.legs; stops.length = snapshot.stops; costs.food = snapshot.food;
        eaten.clear(); snapshot.eaten.forEach((k) => eaten.add(k)); usedRestaurants.clear(); snapshot.used.forEach((k) => usedRestaurants.add(k));
        meals(day * 1440 + DAY_END, true);
        if (hotelNode) travel(hotelNode);
        day++; today = 0; lastIntense = false; now = day * 1440 + DAY_START - 60;
        meals(day * 1440 + DAY_START + 60); now = Math.max(now, day * 1440 + DAY_START);
        continue;
      }
    }
    queue.shift(); today++;
    const cost = e.price * request.people;
    costs.activities += cost;
    const weather = weatherAt(cat, loc.city, begin!);
    addStop({ type: 'activity', key: e.key, name: e.name, category: e.category, tier: e.tier, locationId: e.locationId, arrival, start: begin!, departure: begin! + e.duration, cost,
      note: !e.indoor && weather !== 'clear' ? `Outdoor activity during forecast ${weather}` : undefined });
    now = begin! + e.duration + pace.buffer;
    if (e.intensity === 3 && queue.length) { // fatigue-aware rest
      if (lastIntense || request.advanced.pace !== 'packed') { addStop({ type: 'rest', key: `rest:${e.key}`, name: 'Rest break', locationId: e.locationId, arrival: now, start: now, departure: now + 15, cost: 0 }); now += 15; }
    }
    lastIntense = e.intensity === 3;
  }
  meals(Math.min(now + 30, deadline - 60));
  // Restaurants the user picked that did not fall on a meal window become food breaks.
  for (const id of plan.restaurantIds ?? []) {
    if (usedRestaurants.has(id)) continue;
    const r = cat.restaurants.find((x) => x.id === id), l = r && cat.locations.get(r.locationId)!;
    if (!r || !l || !travel(nodeOf(l))) return { ok: false, reason: 'A selected restaurant cannot be reached.' };
    const begin = fitWindow(l, now, 45);
    if (begin === null) return { ok: false, reason: `${l.name} is closed by the time you can arrive.` };
    const cost = r.averageCost * request.people; costs.food += cost; usedRestaurants.add(id);
    addStop({ type: 'meal', key: `restaurant:${r.id}`, locationId: r.locationId, arrival: now, start: begin, departure: begin + 45, cost, note: `Food break · ${r.cuisine}` });
    now = begin + 45;
  }
  // Stay for every booked night: the return journey starts no earlier than the last day.
  if (request.days > 1 && hotelNode && day < request.days - 1) {
    meals(day * 1440 + DAY_END, true);
    travel(hotelNode);
    for (day++; day < request.days; day++) {
      now = day * 1440 + DAY_START - 60; meals(day * 1440 + DAY_START + 60); now = Math.max(now, day * 1440 + DAY_START);
      if (day < request.days - 1) meals(day * 1440 + DAY_END, true);
    }
    day = request.days - 1;
  }

  // Return.
  const back = journey(ctx, at, p.origin, now);
  if (!back) return { ok: false, reason: `No ${transport.mode} service back to ${p.origin.city}.` };
  if (at !== p.origin) { legs.push(...back); now = back[back.length - 1].arrive; }

  costs.transport = legs.reduce((s, l) => s + l.cost, 0);
  const total = totalCost(costs);
  if (total > request.budget) violations.push(`Total ₹${total} exceeds the budget of ₹${request.budget} by ₹${total - request.budget}.`);
  if (now > deadline) violations.push(`Return at ${fmtTime(now)} misses the ${fmtTime(deadline)} deadline by ${now - deadline} minutes.`);

  const chosen = items, locs = stops.filter((s) => s.type !== 'rest').map((s) => cat.locations.get(s.locationId)!);
  const travelMinutes = legs.reduce((s, l) => s + (l.arrive - l.depart - (l.mode === 'walk' ? 0 : Math.min(l.waitMin, l.arrive - l.depart))), 0);
  const waitMinutes = legs.reduce((s, l) => s + l.waitMin, 0) + stops.reduce((s, x) => s + (x.start - x.arrival), 0);
  const reliability = +(([...locs.map((l) => l.reliability), transport.option.reliability, transport.option.reliability].reduce((a, b) => a + b, 0)) / (locs.length + 2)).toFixed(3);
  const fatigue = Math.min(100, Math.round(chosen.reduce((s, e) => s + (e.intensity - 1) * (e.duration / 60) * 8, 0) / request.days + (travelMinutes / 60) * 4 / request.days));
  const diversity = chosen.length ? Math.round((new Set(chosen.map((e) => e.category)).size / chosen.length) * 100) : 0;
  const experienceScore = comboScore(chosen);
  const feasible = violations.length === 0;
  const quality = qualityScore({
    preference: chosen.length ? chosen.reduce((s, e) => s + e.features.preference, 0) / chosen.length : 0,
    budget: request.budget, cost: total, activityMinutes: chosen.reduce((s, e) => s + e.duration, 0), travelMinutes, waitMinutes,
    itemQuality: chosen.map((e) => e.quality), categories: chosen.map((e) => e.category), reliability,
  }, feasible, request.qualityWeights);

  const itinerary: Itinerary = {
    type: style, feasible, violations, mode: transport.mode, stops, legs, costs, totalCost: total, costPerPerson: Math.ceil(total / request.people),
    remainingBudget: request.budget - total, experienceScore, quality, travelMinutes, waitMinutes, startTime: start, returnTime: now, deadline,
    carbonKg: +legs.reduce((s, l) => s + l.carbonKg, 0).toFixed(1), reliability, fatigue, diversity,
    experienceKeys: chosen.map((e) => e.key), hotelId: hotel?.id, explanation: [], city: p.city,
  };
  return feasible ? { ok: true, itinerary } : { ok: false, reason: violations.join(' '), itinerary };
}

/** Keep a manageable candidate pool: the best, the best value and the cheapest options. */
export function shortlist(items: ScoredExperience[], size = 22) {
  const bestShowPerMovie = new Map<string, ScoredExperience>();
  const rest: ScoredExperience[] = [];
  for (const e of [...items].sort((a, b) => b.score - a.score || a.price - b.price)) {
    if (e.refType !== 'movie') { rest.push(e); continue; }
    const slot = `${Math.floor((e.showtimes![0]) / 240)}`;
    if (!bestShowPerMovie.has(slot)) bestShowPerMovie.set(slot, e);
  }
  const pool = [...rest, ...bestShowPerMovie.values()];
  const movies = items.filter((e) => e.refType === 'movie').sort((a, b) => a.price - b.price || b.score - a.score).slice(0, 2);
  const picked = new Map<string, ScoredExperience>();
  const take = (list: ScoredExperience[], n: number) => list.slice(0, n).forEach((e) => picked.set(e.key, e));
  take([...pool].sort((a, b) => b.score - a.score), Math.ceil(size * 0.55));
  take([...pool].sort((a, b) => valuePer100(b.score, b.price) - valuePer100(a.score, a.price)), Math.ceil(size * 0.2));
  take([...pool].sort((a, b) => a.price - b.price || b.score - a.score), Math.ceil(size * 0.15));
  take([...movies, ...bestShowPerMovie.values()].sort((a, b) => b.score - a.score), 4);
  take(movies, 2);
  return [...picked.values()];
}

const conflicts = (a: ScoredExperience, b: ScoredExperience) => (a.refType === b.refType && a.refId === b.refId) || a.locationId === b.locationId;

/** Step 3: all combinations (exhaustive for short trips, beam search for long ones). */
export function combinations(pool: ScoredExperience[], maxItems: number, perPersonCap: number, beam = 400): ScoredExperience[][] {
  const out: ScoredExperience[][] = [];
  const exhaustive = maxItems <= 3 ? Infinity : beam;
  let frontier: { items: ScoredExperience[]; last: number; cost: number }[] = [{ items: [], last: -1, cost: 0 }];
  for (let k = 1; k <= maxItems && frontier.length; k++) {
    let next: typeof frontier = [];
    for (const f of frontier) for (let i = f.last + 1; i < pool.length; i++) {
      const e = pool[i];
      if (f.cost + e.price > perPersonCap || f.items.some((x) => conflicts(x, e))) continue;
      next.push({ items: [...f.items, e], last: i, cost: f.cost + e.price });
    }
    if (next.length > exhaustive) next = next.sort((a, b) => comboScore(b.items) - comboScore(a.items) || a.cost - b.cost).slice(0, beam);
    out.push(...next.map((n) => n.items));
    frontier = next;
  }
  return out;
}

export function paretoFront<T extends { totalCost: number; experienceScore: number; travelMinutes: number }>(list: T[]) {
  const sorted = [...list].sort((a, b) => a.totalCost - b.totalCost || b.experienceScore - a.experienceScore);
  return sorted.filter((a, i) => !sorted.slice(0, i).some((b) => b.totalCost <= a.totalCost && b.experienceScore >= a.experienceScore && b.travelMinutes <= a.travelMinutes));
}

/** Z = w1·E + w2·V + w3·D + w4·R − w5·F. V is value for money normalised across the feasible set. */
export function objective(list: Itinerary[], request: TripRequest) {
  // Spending under 30% of the budget earns no extra value credit, so near-free plans cannot swamp experience.
  const efficiency = list.map((i) => i.experienceScore / Math.max(i.totalCost, 0.3 * request.budget, 100));
  const max = Math.max(...efficiency, 1e-9);
  // V blends score-per-rupee with the share of budget left unspent.
  const value = list.map((i, n) => 0.6 * (efficiency[n] / max) + 0.4 * (1 - i.totalCost / request.budget));
  const frugal = { frugal: 1.6, balanced: 1, premium: 0.4 }[request.advanced.spendingStyle] * (1.5 - request.advanced.premiumWillingness);
  list.forEach((it, i) => {
    it.objective = +(0.55 * it.experienceScore + 0.2 * frugal * value[i] * 100 + 0.1 * it.diversity + 0.15 * it.reliability * 100 - 0.1 * it.fatigue).toFixed(2);
  });
}

export interface PlanResult {
  feasible: boolean; city: string; plans: { key: 'cheapest' | 'best_experience' | 'balanced'; label: string; itinerary: Itinerary }[];
  alternatives: Itinerary[]; upgrade: ReturnType<typeof compareUpgrade> | null; extraSpend: ReturnType<typeof compareUpgrade> | null; notices: string[]; infeasibility: string[]; evaluated: number;
}

/** Cheap lower bound used to discard combinations that cannot fit the budget before timing them. */
const activityFloor = (items: ScoredExperience[], people: number) => items.reduce((s, e) => s + e.price * people, 0);

export function search(p: Prepared) {
  const { request } = p;
  const { start, deadline } = tripWindow(request);
  const perDay = PACE[request.advanced.pace].perDay;
  const hours = (deadline - start) / 60;
  const maxItems = Math.min(perDay * request.days, request.days === 1 ? Math.max(1, Math.floor(hours / 1.6)) : 8);
  const pool = shortlist(p.experiences, request.days > 1 ? 26 : 22);
  const combos = combinations(pool, maxItems, request.budget / request.people, request.days > 1 ? 120 : 500);
  const transports = p.transports;
  const feasible: Itinerary[] = [], reasons = new Map<string, number>();
  let evaluated = 0, cheapestOverBudget: Itinerary | undefined, earliestLate: Itinerary | undefined;

  const hotelFloor = p.nights && p.hotels.length ? Math.min(...p.hotels.map((h) => hotelCost(h, request.people, p.nights))) : 0;
  const consider = (items: ScoredExperience[], transport: Transport, style: Style) => {
    evaluated++;
    let r = build(p, { items, transport, style });
    if (!r.ok && style === 'cheap') { // eating is optional when it is the only thing breaking a constraint
      const r2 = build(p, { items, transport, style, skipMeals: true });
      if (r2.ok) { r2.itinerary.explanation.push('Meal stops are left out to stay within your limits.'); r = r2; }
    }
    if (r.ok) { feasible.push(r.itinerary); return; }
    const key = r.reason.replace(/[₹\d:]+/g, '#');
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
    const it = r.itinerary;
    if (it && it.returnTime <= deadline && (!cheapestOverBudget || it.totalCost < cheapestOverBudget.totalCost)) cheapestOverBudget = it;
    if (it && (!earliestLate || it.returnTime < earliestLate.returnTime)) earliestLate = it;
  };

  // Rank combinations so the expensive timing step only runs on promising and cheap candidates.
  const affordable = combos.filter((c) => activityFloor(c, request.people) + hotelFloor <= request.budget);
  const top = [...affordable].sort((a, b) => comboScore(b) - comboScore(a)).slice(0, 700);
  const cheap = [...affordable].sort((a, b) => activityFloor(a, 1) - activityFloor(b, 1) || comboScore(b) - comboScore(a)).slice(0, 150);
  const valued = [...affordable].sort((a, b) => valuePer100(comboScore(b), activityFloor(b, 1)) - valuePer100(comboScore(a), activityFloor(a, 1))).slice(0, 200);
  for (const t of transports) {
    for (const c of cheap) consider(c, t, 'cheap');
    for (const c of top) consider(c, t, 'best');
    for (const c of new Set([...top.slice(0, 300), ...valued])) consider(c, t, 'balanced');
  }
  if (!affordable.length && pool.length) for (const t of transports) consider([pool.reduce((a, b) => (a.price <= b.price ? a : b))], t, 'cheap');
  return { feasible, reasons, evaluated, cheapestOverBudget, earliestLate, transports };
}

const sig = (i: Itinerary) => [...i.experienceKeys].sort().join('|');

function infeasibility(p: Prepared, s: ReturnType<typeof search>) {
  const out: string[] = [];
  const { deadline, start } = tripWindow(p.request);
  if (deadline <= start) out.push('The return deadline is not after the start time.');
  if (!p.experiences.length) out.push('No experiences match your restrictions, opening hours and budget. Try widening the distance limit or removing an "avoid" category.');
  if (p.nights && !p.hotels.length) out.push('Accommodation is required but no hotel meets your comfort and accessibility requirements.');
  if (s.cheapestOverBudget) out.push(`The budget is too low: the cheapest on-time plan found costs ₹${s.cheapestOverBudget.totalCost}, ₹${s.cheapestOverBudget.totalCost - p.request.budget} more than your ₹${p.request.budget}.`);
  else if (s.earliestLate) out.push(`The return deadline cannot be met: the earliest possible return found is ${fmtTime(s.earliestLate.returnTime)}.`);
  const top = [...s.reasons.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!s.cheapestOverBudget && !s.earliestLate && top) out.push(top[0].replace(/#/g, '…'));
  if (p.request.transport !== 'any') out.push(`You restricted transport to ${p.request.transport}; choosing "any" lets TripWise try the alternatives.`);
  return out;
}

export function explain(it: Itinerary, p: Prepared, all: Itinerary[], label: string) {
  const items = it.experienceKeys.map((k) => p.experiences.find((e) => e.key === k)!).filter(Boolean);
  const lines: string[] = [];
  const minCost = Math.min(...all.map((x) => x.totalCost)), maxScore = Math.max(...all.map((x) => x.experienceScore));
  if (label === 'cheapest') lines.push(`Lowest spend of all ${all.length} feasible plans found: ₹${it.totalCost}.`);
  if (label === 'best_experience') lines.push(`Highest experience score of all feasible plans: ${it.experienceScore}/100, ₹${it.totalCost - minCost} above the cheapest plan.`);
  if (label === 'balanced') lines.push(`Best trade-off between experience, value, variety, reliability and fatigue: ${it.experienceScore}/100 (best possible ${maxScore}) for ₹${it.totalCost}.`);
  const wanted = items.filter((e) => p.request.interests[e.category]);
  if (wanted.length) lines.push(`Matches your interests with ${wanted.map((e) => `${e.name.replace(' (Demo)', '')} (${e.category})`).join(', ')}.`);
  const gem = items.find((e) => p.cat.locations.get(e.locationId)!.popularity < 40 && e.features.preference >= 70);
  if (gem) lines.push(`Hidden gem: ${gem.name.replace(' (Demo)', '')} is lower-profile but a strong match.`);
  lines.push(`Travels by ${[...new Set(it.legs.filter((l) => l.mode !== 'walk').map((l) => l.service.toLowerCase()))].join(', ') || 'walking'}; you are back at ${fmtTime(it.returnTime)}, ${it.deadline - it.returnTime} minutes before the deadline, with ₹${it.remainingBudget} unspent.`);
  return lines;
}

/** Automatic planner: up to three distinct feasible alternatives. Never pads with infeasible ones. */
export function plan(cat: Catalog, request: TripRequest): PlanResult {
  const p = prepare(cat, request);
  const s = search(p);
  const all = s.feasible.filter((i) => i.experienceKeys.length);
  if (!all.length) return { feasible: false, city: p.city, plans: [], alternatives: [], upgrade: null, extraSpend: null, notices: p.notices, infeasibility: infeasibility(p, s), evaluated: s.evaluated };
  objective(all, request);
  const cheapest = [...all].sort((a, b) => a.totalCost - b.totalCost || b.experienceScore - a.experienceScore)[0];
  const best = [...all].sort((a, b) => b.experienceScore - a.experienceScore || b.quality.total - a.quality.total || a.totalCost - b.totalCost)[0];
  const front = paretoFront(all);
  const distinct = (i: Itinerary) => sig(i) !== sig(cheapest) && sig(i) !== sig(best) && i.totalCost <= best.totalCost;
  const byZ = (a: Itinerary, b: Itinerary) => b.objective! - a.objective! || a.totalCost - b.totalCost;
  const balanced = front.filter(distinct).sort(byZ)[0] ?? all.filter(distinct).sort(byZ)[0];
  const plans: PlanResult['plans'] = [{ key: 'cheapest', label: 'Cheapest', itinerary: { ...cheapest, type: 'cheapest' } }];
  if (sig(best) !== sig(cheapest)) plans.push({ key: 'best_experience', label: 'Best experience', itinerary: { ...best, type: 'best_experience' } });
  if (balanced) plans.push({ key: 'balanced', label: 'Best balanced', itinerary: { ...balanced, type: 'balanced' } });
  for (const x of plans) x.itinerary.explanation = [...explain(x.itinerary, p, all, x.key), ...x.itinerary.explanation];
  if (plans.length < 3) p.notices.push(`Only ${plans.length} genuinely different feasible plan(s) exist for these constraints.`);

  const seen = new Set(plans.map((x) => sig(x.itinerary)));
  const alternatives: Itinerary[] = [];
  for (const i of [...all].sort(byZ)) { if (!seen.has(sig(i))) { seen.add(sig(i)); alternatives.push({ ...i, type: 'alternative', explanation: explain(i, p, all, 'alternative') }); } if (alternatives.length === 6) break; }

  // "Is paying more worth it?" — the balanced (or cheapest) plan against the best experience plan.
  const names = (i: Itinerary) => i.stops.filter((x) => x.type === 'activity').map((x) => x.name.replace(' (Demo)', '')).join(' + ');
  const base = balanced && balanced.totalCost < best.totalCost ? balanced : cheapest;
  const upgrade = sig(base) !== sig(best)
    ? compareUpgrade({ label: names(base), cost: base.totalCost, score: base.experienceScore }, { label: names(best), cost: best.totalCost, score: best.experienceScore }, request.budget, request.advanced.premiumWillingness)
    : null;
  // What would ₹500 more than the recommended plan buy?
  const rec = balanced ?? cheapest;
  const within = all.filter((i) => i.totalCost > rec.totalCost && i.totalCost <= Math.min(rec.totalCost + 500, request.budget) && sig(i) !== sig(rec))
    .sort((a, b) => b.experienceScore - a.experienceScore || a.totalCost - b.totalCost)[0];
  const extraSpend = within
    ? compareUpgrade({ label: names(rec), cost: rec.totalCost, score: rec.experienceScore }, { label: names(within), cost: within.totalCost, score: within.experienceScore }, request.budget, request.advanced.premiumWillingness)
    : null;
  const same = upgrade && extraSpend && upgrade.proposed.label === extraSpend.proposed.label && upgrade.current.label === extraSpend.current.label;
  return { feasible: true, city: p.city, plans, alternatives, upgrade, extraSpend: same ? null : extraSpend, notices: p.notices, infeasibility: [], evaluated: s.evaluated };
}
