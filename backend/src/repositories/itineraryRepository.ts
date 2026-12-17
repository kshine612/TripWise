/** Saved itinerary snapshots plus their normalised rows. Calculated values are never treated as source data. */
import { db } from '../core/database';
import { notFound } from '../core/exceptions';
import { getTripFor } from './tripRepository';
import type { Itinerary } from '../models/types';

async function insertChildren(trx: typeof db, id: number, it: Itinerary) {
  if (it.stops.length) await trx('itinerary_stops').insert(it.stops.map((s, i) => ({ itinerary_id: id, location_id: s.locationId, sequence: i, arrival: s.arrival, departure: s.departure })));
  await trx('itinerary_costs').insert(Object.entries(it.costs).map(([category, amount]) => ({ itinerary_id: id, category, amount: Math.round(amount) })));
  if (it.legs.length) await trx('itinerary_transport_legs').insert(it.legs.map((l) => ({ itinerary_id: id, mode: l.mode, origin_id: l.fromId ?? null, destination_id: l.toId ?? null, cost: Math.round(l.cost) })));
  if (it.explanation.length) await trx('itinerary_recommendations').insert(it.explanation.map((reason) => ({ itinerary_id: id, reason })));
  const { total, band: _band, ...parts } = it.quality;
  await trx('itinerary_score_breakdowns').insert(Object.entries({ ...parts, total }).map(([dimension, value]) => ({ itinerary_id: id, dimension, value })));
}

export async function saveItinerary(tripId: number, it: Itinerary) {
  return db.transaction(async (trx) => {
    const [row] = await trx('itineraries').insert({ trip_id: tripId, type: it.type, score: it.quality.total, total_cost: Math.round(it.totalCost), feasible: it.feasible, snapshot: JSON.stringify(it) }).returning('id');
    await insertChildren(trx as unknown as typeof db, row.id, it);
    return row.id as number;
  });
}
export async function getItinerary(id: number) {
  const row = await db('itineraries').where({ id }).first();
  if (!row) throw notFound('Itinerary');
  return { id: row.id as number, tripId: row.trip_id as number, ...(row.snapshot as Itinerary) };
}
/** An itinerary this user may open (they created or joined its trip). */
export async function getItineraryFor(id: number, userId: number) {
  const it = await getItinerary(id);
  await getTripFor(it.tripId, userId);
  return it;
}
export async function updateItinerary(id: number, it: Itinerary) {
  await getItinerary(id);
  await db.transaction(async (trx) => {
    for (const t of ['itinerary_stops', 'itinerary_costs', 'itinerary_transport_legs', 'itinerary_recommendations', 'itinerary_score_breakdowns']) await trx(t).where({ itinerary_id: id }).del();
    await trx('itineraries').where({ id }).update({ type: it.type, score: it.quality.total, total_cost: Math.round(it.totalCost), feasible: it.feasible, snapshot: JSON.stringify(it) });
    await insertChildren(trx as unknown as typeof db, id, it);
  });
}
export const itinerariesFor = async (tripId: number) => (await db('itineraries').where({ trip_id: tripId }).orderBy('id')).map((r) => ({ id: r.id as number, ...(r.snapshot as Itinerary) }));
