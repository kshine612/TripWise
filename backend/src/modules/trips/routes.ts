import { Router } from 'express';
import { db } from '../../core/database';
import { handle, idParam, parse } from '../../dependencies';
import { tripRequest } from '../../schemas';
import { createTrip, deleteTrip, getTrip, listTrips, updateTrip } from '../../repositories/tripRepository';
import { itinerariesFor } from '../../repositories/itineraryRepository';

export const trips = Router();
trips.get('/trips', handle(async () => listTrips()));
trips.post('/trips', handle(async (req, res) => { const b = parse(tripRequest, req.body); res.status(201); return createTrip(b, b.userId); }));
trips.get('/trips/:id', handle(async (req) => { const id = idParam(req.params.id); const trip = await getTrip(id);
  const last = await db('itinerary_comparisons').where({ trip_id: id }).orderBy('id', 'desc').first();
  return { ...trip, itineraries: await itinerariesFor(id), comparison: last?.comparison ?? null }; }));
trips.put('/trips/:id', handle(async (req) => updateTrip(idParam(req.params.id), parse(tripRequest, req.body))));
trips.delete('/trips/:id', handle(async (req, res) => { await deleteTrip(idParam(req.params.id)); res.status(204).end(); }));
