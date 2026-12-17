import { Router } from 'express';
import { me } from '../../core/auth';
import { db } from '../../core/database';
import { notFound } from '../../core/exceptions';
import { handle, idParam, parse } from '../../dependencies';
import { tripRequest } from '../../schemas';
import { createTrip, deleteTrip, getTripFor, listTrips, updateTrip } from '../../repositories/tripRepository';
import { itinerariesFor } from '../../repositories/itineraryRepository';

export const trips = Router();
trips.get('/trips', handle(async (req) => listTrips(me(req))));
trips.post('/trips', handle(async (req, res) => { const b = parse(tripRequest, req.body); res.status(201); return createTrip(b, me(req)); }));
trips.get('/trips/:id', handle(async (req) => {
  const id = idParam(req.params.id);
  const trip = await getTripFor(id, me(req));
  const last = await db('itinerary_comparisons').where({ trip_id: id }).orderBy('id', 'desc').first();
  return { ...trip, itineraries: await itinerariesFor(id), comparison: last?.comparison ?? null };
}));
trips.put('/trips/:id', handle(async (req) => { const id = idParam(req.params.id); const t = await getTripFor(id, me(req)); if (t.creator_id !== me(req)) throw notFound('Trip'); return updateTrip(id, parse(tripRequest, req.body)); }));
trips.delete('/trips/:id', handle(async (req, res) => { await deleteTrip(idParam(req.params.id), me(req)); res.status(204).end(); }));
