/** Builds an in-memory Catalog straight from the seed JSON (used by seeding and tests). */
import { readFileSync } from 'node:fs';
import type { Catalog, Location } from '../models/types';

const read = (n: string) => JSON.parse(readFileSync(new URL(`./${n}.json`, import.meta.url), 'utf8'));

export function loadSeedCatalog(): Catalog {
  const transport = read('transport');
  return {
    locations: new Map((read('locations') as Location[]).map((l) => [l.id, l])),
    hotels: read('hotels'), activities: read('activities'), shows: read('theatres'), restaurants: read('restaurants'), attractions: read('attractions'),
    transportOptions: transport.options, schedules: transport.schedules, routes: read('routes'),
    crowd: read('crowd'), weather: read('weather'), scenarios: read('disruptions'),
  };
}
