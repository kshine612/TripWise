/** Distances, route graph (Dijkstra / A*), stop ordering (nearest neighbour + 2-opt) and journey legs. */
import type { Catalog, Leg, Location, Mode, TransportOption } from '../models/types';
import { cabFare, ticketCost, vehicleCost } from './budget_engine';

export interface LatLng { lat: number; lng: number }
export interface Node extends LatLng { name: string; city: string; id?: number }

export function haversine(a: LatLng, b: LatLng) {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export const roadKm = (a: LatLng, b: LatLng) => haversine(a, b) * 1.25;

export type Graph = Map<number, { to: number; weight: number }[]>;
/** Shortest path. With no heuristic this is Dijkstra; with an admissible heuristic it is A*. */
export function shortestPath(g: Graph, from: number, to: number, h: (n: number) => number = () => 0) {
  const dist = new Map([[from, 0]]), prev = new Map<number, number>(), open = new Set([from]);
  while (open.size) {
    let cur = -1, best = Infinity;
    for (const n of open) { const f = dist.get(n)! + h(n); if (f < best) { best = f; cur = n; } }
    if (cur === to) {
      const nodes = [to]; while (prev.has(nodes[0])) nodes.unshift(prev.get(nodes[0])!);
      return { distance: dist.get(to)!, path: nodes };
    }
    open.delete(cur);
    for (const e of g.get(cur) ?? []) {
      const d = dist.get(cur)! + e.weight;
      if (d < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, d); prev.set(e.to, cur); open.add(e.to); }
    }
  }
  return null;
}
export function buildRoadGraph(cat: Catalog): Graph {
  const g: Graph = new Map();
  for (const r of cat.routes) { if (!g.has(r.originId)) g.set(r.originId, []); g.get(r.originId)!.push({ to: r.destinationId, weight: r.distance }); }
  return g;
}

export const station = (cat: Catalog, city: string, mode: Mode) =>
  [...cat.locations.values()].find((l) => l.kind === 'station' && l.city === city && l.name.includes({ bus: 'Bus Stand', train: 'Railway', flight: 'Airport' }[mode as 'bus']));

/** Road distance between two places; intercity uses the route graph between bus stands when connected. */
export function roadDistance(cat: Catalog, a: Node, b: Node) {
  if (a.city !== b.city) {
    const x = station(cat, a.city, 'bus'), y = station(cat, b.city, 'bus');
    if (x && y) {
      const found = shortestPath(buildRoadGraph(cat), x.id, y.id, (n) => haversine(cat.locations.get(n)!, y));
      if (found) return found.distance;
    }
  }
  return roadKm(a, b);
}

/** Nearest-neighbour tour from `start`, improved with 2-opt. Returns the visit order. */
export function orderStops<T extends LatLng>(start: LatLng, stops: T[], end: LatLng = start): T[] {
  const left = [...stops], order: T[] = [];
  let at: LatLng = start;
  while (left.length) {
    let bi = 0;
    for (let i = 1; i < left.length; i++) if (haversine(at, left[i]) < haversine(at, left[bi])) bi = i;
    at = left[bi]; order.push(...left.splice(bi, 1));
  }
  const len = (o: T[]) => o.reduce((s, p, i) => s + haversine(i ? o[i - 1] : start, p), 0) + (o.length ? haversine(o[o.length - 1], end) : 0);
  for (let improved = true; improved; ) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) for (let j = i + 1; j < order.length; j++) {
      const next = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
      if (len(next) < len(order) - 1e-9) { order.splice(0, order.length, ...next); improved = true; }
    }
  }
  return order;
}

export interface Transport { mode: Mode; option: TransportOption; local: TransportOption }

/** Concrete options for a mode. Public intercity modes use cabs for the last mile. */
export function transportChoices(cat: Catalog, mode: Mode, intercity: boolean, people: number): Transport[] {
  const by = (name: string) => cat.transportOptions.find((o) => o.name === name)!;
  const cab = by(people <= 3 ? 'Auto rickshaw' : people <= 4 ? 'Mini cab' : 'SUV cab');
  if (mode === 'bike') return [{ mode, option: by('Own motorbike'), local: by('Own motorbike') }];
  if (mode === 'car') return [{ mode, option: by('Own petrol car'), local: by('Own petrol car') }];
  if (!intercity) {
    if (mode === 'cab') return [{ mode, option: cab, local: cab }, { mode, option: by(people <= 4 ? 'Mini cab' : 'SUV cab'), local: by(people <= 4 ? 'Mini cab' : 'SUV cab') }];
    if (mode === 'bus') return [{ mode, option: by('City bus'), local: by('City bus') }];
    if (mode === 'train') return [{ mode, option: by('Metro rail'), local: by('Metro rail') }];
    return [];
  }
  if (mode === 'cab') { const o = by(people <= 4 ? 'Sedan cab' : 'SUV cab'); return [{ mode, option: o, local: cab }]; }
  const services = cat.transportOptions.filter((o) => o.mode === mode && o.pricingModel === 'schedule');
  // Last mile by cab, or by city bus for bus and train travellers. Cab variants stay first (the default).
  const locals = mode === 'flight' ? [cab] : [cab, by('City bus')];
  return locals.flatMap((local) => services.map((option) => ({ mode, option, local })));
}

export interface Ctx { cat: Catalog; people: number; transport: Transport }

const pt = (n: LatLng): [number, number] => [n.lat, n.lng];
function leg(mode: Leg['mode'], service: string, a: Node, b: Node, km: number, depart: number, arrive: number, waitMin: number, cost: number, emission: number, people: number): Leg {
  return { mode, service, from: a.name, to: b.name, fromId: a.id, toId: b.id, distanceKm: +km.toFixed(2), depart, arrive, waitMin, cost,
    carbonKg: +(km * emission * people).toFixed(2), path: [pt(a), pt(b)] };
}

/** One local hop (within a city, or a direct road journey for own vehicle / cab). */
export function roadLeg(ctx: Ctx, a: Node, b: Node, depart: number, option = ctx.transport.local, extraWait = 0): Leg {
  const intercity = a.city !== b.city, km = roadDistance(ctx.cat, a, b), p = option.params, people = ctx.people;
  if (km < 0.6) { const t = Math.ceil((km / 4.5) * 60); return leg('walk', 'Walk', a, b, km, depart, depart + t, 0, 0, 0, people); }
  const speed = intercity ? p.speed : p.localSpeed;
  const travel = Math.max(3, Math.round((km / speed) * 60)) + (intercity ? Math.floor(km / 150) * 20 : 0); // comfort halts
  const wait = (p.waitMin ?? 0) + extraWait;
  let cost = 0;
  if (option.pricingModel === 'fuel') cost = vehicleCost(km, option, people, intercity, 1);
  else if (option.pricingModel === 'metered') cost = cabFare(km, option, people, depart, intercity);
  else cost = ticketCost(p.fare, people);
  return leg(option.mode, option.name, a, b, km, depart, depart + wait + travel, wait, cost, p.emission, people);
}

const asNode = (l: Location): Node => ({ id: l.id, name: l.name, city: l.city, lat: l.lat, lng: l.lng });

/**
 * Full journey between two places. Intercity public transport is multi-modal:
 * cab to station -> scheduled service (with transfers) -> cab to the destination, one leg per hop.
 * `earliest`: leave at or after `time`. `latest`: the latest departure that still arrives by `time`.
 */
export function journey(ctx: Ctx, a: Node, b: Node, time: number, kind: 'earliest' | 'latest' = 'earliest'): Leg[] | null {
  const { cat, transport: t } = ctx;
  if (a.city === b.city || t.option.pricingModel !== 'schedule') {
    const opt = a.city === b.city ? t.local : t.option;
    if (opt.params.maxKm && roadDistance(cat, a, b) > opt.params.maxKm) return null;
    const probe = roadLeg(ctx, a, b, time, opt);
    return kind === 'earliest' ? [probe] : [roadLeg(ctx, a, b, time - (probe.arrive - probe.depart), opt)];
  }
  const s = station(cat, a.city, t.mode), d = station(cat, b.city, t.mode);
  if (!s || !d) return null;
  const buffer = t.mode === 'flight' ? 60 : 15;
  const first = roadLeg(ctx, a, asNode(s), 0, t.local), last = roadLeg(ctx, asNode(d), b, 0, t.local);
  const chain = kind === 'earliest'
    ? findServices(cat, t.option.id, s.id, d.id, time + first.arrive + buffer)
    : latestServices(cat, t.option.id, s.id, d.id, time - last.arrive - 10);
  if (!chain) return null;
  const start = chain[0].departure - buffer - first.arrive;
  if (kind === 'latest' && start < 0) return null;
  const out: Leg[] = [roadLeg(ctx, a, asNode(s), kind === 'earliest' ? time : start, t.local)];
  let prevArrive = out[0].arrive;
  for (const c of chain) {
    const from = cat.locations.get(c.originId)!, to = cat.locations.get(c.destinationId)!;
    const km = haversine(from, to) * (t.mode === 'flight' ? 1 : 1.2);
    out.push(leg(t.mode, t.option.name, asNode(from), asNode(to), km, c.departure, c.arrival, c.departure - prevArrive,
      ticketCost(c.fare, ctx.people, t.option.params.luggage ?? 0), t.option.params.emission, ctx.people));
    prevArrive = c.arrival;
  }
  out.push(roadLeg(ctx, asNode(d), b, prevArrive + 10, t.local));
  return out;
}

export interface Service { originId: number; destinationId: number; departure: number; arrival: number; fare: number }
const TRANSFER = 30;
const serviceIndex = new WeakMap<Catalog, Map<string, Service[]>>();
function servicesFrom(cat: Catalog, optionId: number, origin: number) {
  let index = serviceIndex.get(cat);
  if (!index) {
    index = new Map();
    for (const s of cat.schedules) { const k = `${s.optionId}:${s.originId}`; if (!index.has(k)) index.set(k, []); index.get(k)!.push(s); }
    serviceIndex.set(cat, index);
  }
  return index.get(`${optionId}:${origin}`) ?? [];
}

/** Time-dependent Dijkstra over daily-repeating timetables (up to 2 transfers). */
export function findServices(cat: Catalog, optionId: number, origin: number, dest: number, ready: number): Service[] | null {
  const best = new Map<number, number>([[origin, ready]]), via = new Map<number, Service>(), queue = new Set([origin]), hops = new Map([[origin, 0]]);
  while (queue.size) {
    let at = -1; for (const n of queue) if (at < 0 || best.get(n)! < best.get(at)!) at = n;
    queue.delete(at);
    if (at === dest) break;
    if (hops.get(at)! >= 3) continue;
    const t = best.get(at)! + (at === origin ? 0 : TRANSFER);
    for (const s of servicesFrom(cat, optionId, at)) {
      let day = Math.floor(t / 1440); if (day * 1440 + s.departure < t) day++;
      const dep = day * 1440 + s.departure, arr = day * 1440 + s.arrival;
      if (arr < (best.get(s.destinationId) ?? Infinity)) {
        best.set(s.destinationId, arr); via.set(s.destinationId, { ...s, departure: dep, arrival: arr });
        hops.set(s.destinationId, hops.get(at)! + 1); queue.add(s.destinationId);
      }
    }
  }
  if (!via.has(dest)) return null;
  const chain: Service[] = []; for (let n = dest; n !== origin; n = via.get(n)!.originId) chain.unshift(via.get(n)!);
  return chain;
}

export function latestServices(cat: Catalog, optionId: number, origin: number, dest: number, deadline: number): Service[] | null {
  const departures = [...new Set(servicesFrom(cat, optionId, origin).map((s) => s.departure))];
  const candidates: number[] = [];
  for (let day = Math.floor(deadline / 1440); day >= 0; day--) for (const d of departures) candidates.push(day * 1440 + d);
  for (const ready of candidates.filter((c) => c <= deadline).sort((x, y) => y - x)) {
    const chain = findServices(cat, optionId, origin, dest, ready);
    if (chain && chain[chain.length - 1].arrival <= deadline) return chain;
  }
  return null;
}
