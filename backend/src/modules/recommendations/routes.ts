import { Router } from 'express';
import { z } from 'zod';
import { handle, parse } from '../../dependencies';
import { badRequest } from '../../core/exceptions';
import { bestCombination, comboScore, compareUpgrade, experiencesIn, scoreExperience, valuePer100 } from '../../engines/experience_engine';
import { objective, plan, prepare, search } from '../../engines/optimization_engine';
import { qualityScore } from '../../engines/quality_engine';
import { getCatalog } from '../../repositories/catalogRepository';
import { getItineraryFor } from '../../repositories/itineraryRepository';
import { me } from '../../core/auth';
import { tripRequest } from '../../schemas';
import type { TripRequest } from '../../models/types';

export const recommendations = Router();

async function scored(request: TripRequest, keys: string[]) {
  const cat = await getCatalog(), city = request.destination ?? request.origin.city;
  const all = experiencesIn(cat, city);
  return keys.map((k) => {
    const e = all.find((x) => x.key === k);
    if (!e) throw badRequest(`Unknown experience ${k} in ${city}`);
    return scoreExperience(e, { cat, request, near: request.origin.city === city ? request.origin : cat.locations.get(e.locationId)! });
  });
}

recommendations.post('/experience/evaluate', handle(async (req) => {
  const b = parse(z.object({ request: tripRequest, keys: z.array(z.string()).min(1).max(50) }), req.body);
  return (await scored(b.request, b.keys)).map((e) => ({ ...e, cost: e.price * b.request.people, valuePer100: valuePer100(e.score, e.price * b.request.people) }));
}));

/** Compare two combinations; also returns the best combination within the given activity budget. */
recommendations.post('/experience/compare', handle(async (req) => {
  const b = parse(z.object({ request: tripRequest, a: z.array(z.string()).min(1).max(6), b: z.array(z.string()).min(1).max(6), activityBudget: z.number().positive().optional() }), req.body);
  const people = b.request.people, budget = b.activityBudget ?? b.request.budget;
  const summary = async (keys: string[]) => {
    const items = await scored(b.request, keys);
    return { items, label: items.map((e) => e.name.replace(' (Demo)', '')).join(' + '), cost: items.reduce((s, e) => s + e.price * people, 0), score: comboScore(items) };
  };
  const [a, c] = [await summary(b.a), await summary(b.b)];
  const p = prepare(await getCatalog(), { ...b.request, budget });
  const best = bestCombination(p.experiences, Math.floor(budget / people), 3);
  return { a, b: c, comparison: compareUpgrade(a, c, budget, b.request.advanced.premiumWillingness),
    bestWithinBudget: best && { items: best.items, score: best.score, cost: best.cost * people, unspent: budget - best.cost * people } };
}));

recommendations.post('/optimizer/generate', handle(async (req) => {
  const r = plan(await getCatalog(), parse(tripRequest, req.body));
  return { feasible: r.feasible, evaluated: r.evaluated, plans: r.plans, alternatives: r.alternatives, infeasibility: r.infeasibility };
}));
recommendations.post('/optimizer/rank', handle(async (req) => {
  const b = parse(z.object({ request: tripRequest, limit: z.number().int().min(1).max(50).default(10) }), req.body);
  const found = search(prepare(await getCatalog(), b.request)).feasible.filter((i) => i.experienceKeys.length);
  objective(found, b.request);
  const unique = new Map(found.sort((x, y) => y.objective! - x.objective!).reverse().map((i) => [[...i.experienceKeys].sort().join('|'), i]));
  return [...unique.values()].sort((x, y) => y.objective! - x.objective!).slice(0, b.limit);
}));
recommendations.post('/recommendations/explain', handle(async (req) => {
  const b = parse(z.object({ itineraryId: z.number().int() }), req.body);
  const it = await getItineraryFor(b.itineraryId, me(req));
  return { explanation: it.explanation, violations: it.violations, quality: it.quality };
}));
recommendations.post('/quality/evaluate', handle(async (req) => {
  const n = z.number().min(0);
  const b = parse(z.object({ preference: n.max(100), budget: n, cost: n, activityMinutes: n, travelMinutes: n, waitMinutes: n, itemQuality: z.array(n.max(100)), categories: z.array(z.string()), reliability: n.max(1),
    feasible: z.boolean().default(true), weights: z.record(z.string(), z.number().min(0)).optional() }), req.body);
  return qualityScore(b, b.feasible && b.cost <= b.budget, b.weights);
}));
