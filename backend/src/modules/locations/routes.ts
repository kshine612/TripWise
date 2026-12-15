import { Router } from 'express';
import { z } from 'zod';
import { handle, parse } from '../../dependencies';
import { haversine } from '../../engines/route_engine';
import { experiencesIn } from '../../engines/experience_engine';
import { getCatalog } from '../../repositories/catalogRepository';

export const locations = Router();
locations.get('/locations/nearby', handle(async (req) => {
  const q = parse(z.object({ lat: z.coerce.number(), lng: z.coerce.number(), radiusKm: z.coerce.number().positive().max(2000).default(10), kind: z.string().optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }), req.query);
  const cat = await getCatalog();
  return [...cat.locations.values()].filter((l) => !q.kind || l.kind === q.kind).map((l) => ({ ...l, distanceKm: +haversine(q, l).toFixed(2) }))
    .filter((l) => l.distanceKm <= q.radiusKm).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, q.limit);
}));
locations.get('/cities', handle(async () => {
  const cat = await getCatalog(); const byCity = new Map<string, { lat: number; lng: number; n: number }>();
  for (const l of cat.locations.values()) { const c = byCity.get(l.city) ?? { lat: 0, lng: 0, n: 0 }; c.lat += l.lat; c.lng += l.lng; c.n++; byCity.set(l.city, c); }
  return [...byCity].map(([name, c]) => ({ name, lat: +(c.lat / c.n).toFixed(4), lng: +(c.lng / c.n).toFixed(4) }));
}));
/** Every bookable experience option in a city, used by the manual planner. */
locations.get('/experiences', handle(async (req) => {
  const cat = await getCatalog(); const city = String(req.query.city ?? 'Ahmedabad');
  return experiencesIn(cat, city).map((e) => ({ ...e, location: cat.locations.get(e.locationId) }));
}));
