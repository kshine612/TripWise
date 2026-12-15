/** Orchestrates planning and persistence. Engines stay pure; only this layer writes to the database. */
import { db } from '../core/database';
import { plan, prepare } from '../engines/optimization_engine';
import type { Itinerary, TripRequest } from '../models/types';
import { getCatalog } from '../repositories/catalogRepository';
import { saveItinerary } from '../repositories/itineraryRepository';
import { createTrip, updateTrip } from '../repositories/tripRepository';

export async function autoPlan(request: TripRequest & { userId?: number }, tripId?: number) {
  const cat = await getCatalog();
  // A signed-up user's saved factor weights apply unless the request brings its own.
  if (request.userId && !request.weights) {
    const rows = await db('preference_weights').where({ user_id: request.userId });
    if (rows.length) request = { ...request, weights: Object.fromEntries(rows.map((r) => [r.factor, r.weight])) };
  }
  const result = plan(cat, request);
  const trip = tripId ? await updateTrip(tripId, request, 'planned') : await createTrip(request, request.userId, result.feasible ? 'planned' : 'infeasible');
  const save = async (it: Itinerary) => Object.assign(it, { id: await saveItinerary(trip.id, it), tripId: trip.id });
  for (const p of result.plans) await save(p.itinerary);
  for (const a of result.alternatives) await save(a);
  await db('itinerary_comparisons').insert({ trip_id: trip.id, comparison: JSON.stringify({ upgrade: result.upgrade, extraSpend: result.extraSpend, notices: result.notices, infeasibility: result.infeasibility }) });
  if (result.feasible) {
    const scored = prepare(cat, request).experiences.sort((a, b) => b.score - a.score).slice(0, 30);
    await db('experience_evaluations').where({ trip_id: trip.id }).del();
    if (scored.length) await db('experience_evaluations').insert(scored.map((e) => ({ trip_id: trip.id, experience_key: e.key, score: e.score, features: JSON.stringify(e.features) })));
  }
  return { tripId: trip.id as number, code: trip.code as string, request, ...result };
}
