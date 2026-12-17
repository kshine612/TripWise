import { Router } from 'express';
import { z } from 'zod';
import { handle, idParam, parse } from '../../dependencies';
import { badRequest } from '../../core/exceptions';
import { getCatalog } from '../../repositories/catalogRepository';
import { getItinerary, getItineraryFor, saveItinerary, updateItinerary } from '../../repositories/itineraryRepository';
import { me } from '../../core/auth';
import { createTrip, getTripFor } from '../../repositories/tripRepository';
import { selections, tripRequest } from '../../schemas';
import { autoPlan } from '../../services/plannerService';
import { manualPlan } from '../../services/manualService';
import { surprise } from '../../services/surpriseService';

export const itinerary = Router();
const manualBody = z.object({ request: tripRequest, selections, save: z.boolean().default(false) });

itinerary.post('/planner/auto', handle(async (req) => autoPlan({ ...parse(tripRequest, req.body), userId: me(req) })));
itinerary.post('/planner/manual', handle(async (req) => {
  const b = parse(manualBody, req.body);
  const request = { ...b.request, mode: 'manual' as const };
  const result = manualPlan(await getCatalog(), request, b.selections);
  if (b.save && result.itinerary) {
    const trip = await createTrip(request, me(req), result.itinerary.feasible ? 'planned' : 'infeasible');
    Object.assign(result.itinerary, { id: await saveItinerary(trip.id, result.itinerary), tripId: trip.id });
  }
  return result;
}));
itinerary.post('/planner/validate', handle(async (req) => {
  const b = parse(manualBody, req.body);
  const r = manualPlan(await getCatalog(), b.request, b.selections);
  return { valid: !!r.itinerary?.feasible, problems: r.problems, totalCost: r.itinerary?.totalCost ?? null, returnTime: r.itinerary?.returnTime ?? null };
}));
itinerary.post('/planner/surprise', handle(async (req) => {
  const request = parse(tripRequest, req.body);
  const result = surprise(await getCatalog(), request);
  if (result.ideas.length) {
    const trip = await createTrip(request, me(req), 'planned');
    for (const idea of result.ideas) Object.assign(idea.itinerary, { id: await saveItinerary(trip.id, idea.itinerary), tripId: trip.id });
  }
  return result;
}));
itinerary.get('/itineraries/:id', handle(async (req) => getItineraryFor(idParam(req.params.id), me(req))));
/** Edit a saved itinerary: send new selections, which are re-timed, re-costed and re-validated. */
itinerary.put('/itineraries/:id', handle(async (req) => {
  const id = idParam(req.params.id);
  const current = await getItineraryFor(id, me(req));
  const sel = parse(selections, req.body);
  const trip = await getTripFor(current.tripId, me(req));
  const result = manualPlan(await getCatalog(), trip.request, sel);
  if (!result.itinerary) throw badRequest('These selections cannot be scheduled', result.problems);
  await updateItinerary(id, result.itinerary);
  return getItinerary(id);
}));
itinerary.post('/itineraries/:id/feedback', handle(async (req, res) => {
  const b = parse(z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(500).optional() }), req.body);
  const it = await getItineraryFor(idParam(req.params.id), me(req));
  const { db } = await import('../../core/database');
  await db('user_feedback').insert({ itinerary_id: it.id, rating: b.rating, comment: b.comment ?? null, user_id: me(req) });
  res.status(201); return { saved: true };
}));
