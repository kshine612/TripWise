import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../core/database';
import { badRequest, notFound } from '../../core/exceptions';
import { handle, idParam, parse } from '../../dependencies';
import { replan } from '../../engines/replanning_engine';
import { getCatalog } from '../../repositories/catalogRepository';
import { me } from '../../core/auth';
import { getItineraryFor, saveItinerary } from '../../repositories/itineraryRepository';
import { getTripFor } from '../../repositories/tripRepository';
import { changes, disruption, tripRequest } from '../../schemas';
import { simulate } from '../../services/simulationService';
import type { Disruption, TripRequest } from '../../models/types';

export const simulations = Router();

simulations.post('/simulations', handle(async (req) => {
  const b = parse(z.object({ request: tripRequest, changes, planKey: z.enum(['cheapest', 'best_experience', 'balanced']).default('balanced'), tripId: z.number().int().optional() }), req.body);
  if (b.tripId) await getTripFor(b.tripId, me(req));
  const result = simulate(await getCatalog(), b.request, b.changes, b.planKey);
  const [row] = await db('simulation_runs').insert({ trip_id: b.tripId ?? null, user_id: me(req), input_changes: JSON.stringify(b.changes), output_snapshot: JSON.stringify(result) }).returning('id');
  return { id: row.id, ...result };
}));
simulations.get('/simulations/:id', handle(async (req) => {
  const row = await db('simulation_runs').where({ id: idParam(req.params.id), user_id: me(req) }).first();
  if (!row) throw notFound('Simulation');
  return { id: row.id, ...row.output_snapshot };
}));
simulations.get('/replanning/scenarios', handle(async () => (await getCatalog()).scenarios));

async function run(body: unknown, userId: number) {
  const b = parse(z.object({ itineraryId: z.number().int(), disruption }), body);
  const current = await getItineraryFor(b.itineraryId, userId);
  const trip = await getTripFor(current.tripId, userId);
  const request = trip.request as TripRequest;
  const scenario = b.disruption as Disruption;
  try {
    return { trip, scenario, result: replan(await getCatalog(), request, current, scenario) };
  } catch (e) {
    throw badRequest((e as Error).message);
  }
}
/** Preview the effect of a disruption without saving anything but the event. */
simulations.post('/replanning/disrupt', handle(async (req) => {
  const { trip, scenario, result } = await run(req.body, me(req));
  await db('disruptions').insert({ trip_id: trip.id, type: scenario.type, affected_stop: scenario.stopIndex ?? null, delay: scenario.delayMinutes ?? null, payload: JSON.stringify(scenario) });
  return result;
}));
/** Accept the replanned itinerary and save it as a new version. */
simulations.post('/replanning/optimize', handle(async (req) => {
  const { trip, result } = await run(req.body, me(req));
  const updated = { ...result.updated, type: 'replanned', explanation: [result.message] };
  const id = await saveItinerary(trip.id, updated);
  return { ...result, updated: { ...updated, id, tripId: trip.id } };
}));
