import { db } from '../core/database';
import { loadSeedCatalog } from './load';

const c = loadSeedCatalog();
const j = JSON.stringify;
// Re-running setup keeps existing data (and saved trips). Use "npm run db:seed -- --force" to reload the catalog.
if (!process.argv.includes('--force') && (await db('locations').first())) {
  console.log('Catalog already seeded.');
  await db.destroy();
  process.exit(0);
}
await db.transaction(async (trx) => {
  // Catalog tables only. CASCADE also clears saved itinerary rows that point at old locations.
  await trx.raw('TRUNCATE locations, transport_options, disruption_scenarios, weather_conditions RESTART IDENTITY CASCADE');
  const ins = async (table: string, rows: object[]) => { for (let i = 0; i < rows.length; i += 400) await trx(table).insert(rows.slice(i, i + 400)); };
  await ins('locations', [...c.locations.values()].map((l) => ({ id: l.id, name: l.name, kind: l.kind, address: l.address, latitude: l.lat, longitude: l.lng, city: l.city, opens: l.opens, closes: l.closes, reliability: l.reliability, popularity: l.popularity, wheelchair: l.wheelchair, is_demo: l.isDemo })));
  await ins('hotels', c.hotels.map((h) => ({ id: h.id, location_id: h.locationId, room_price: h.roomPrice, capacity: h.capacity, meal_inclusions: j(h.mealInclusions), comfort: h.comfort, quality: h.quality })));
  await ins('activities', c.activities.map((a) => ({ id: a.id, location_id: a.locationId, category: a.category, price: a.price, premium_price: a.premiumPrice, duration: a.duration, quality: a.quality })));
  await ins('activity_attributes', c.activities.map((a) => ({ activity_id: a.id, intensity: a.intensity, uniqueness: a.uniqueness, group_suitability: a.groupSuitability, indoor: a.indoor, tags: j(a.tags) })));
  await ins('theatres', c.shows.map((s) => ({ id: s.id, location_id: s.locationId, movie: s.movie, showtime: s.showtime, ticket_price: s.ticketPrice, duration: s.duration, quality: s.quality })));
  await ins('restaurants', c.restaurants.map((r) => ({ id: r.id, location_id: r.locationId, cuisine: r.cuisine, average_cost: r.averageCost, food_types: j(r.foodTypes), quality: r.quality })));
  await ins('attractions', c.attractions.map((a) => ({ id: a.id, location_id: a.locationId, category: a.category, entry_fee: a.entryFee, duration: a.duration, quality: a.quality, uniqueness: a.uniqueness, indoor: a.indoor })));
  await ins('transport_options', c.transportOptions.map((o) => ({ id: o.id, mode: o.mode, name: o.name, pricing_model: o.pricingModel, reliability: o.reliability, params: j(o.params) })));
  await ins('transport_schedules', c.schedules.map((s) => ({ id: s.id, option_id: s.optionId, origin_id: s.originId, destination_id: s.destinationId, departure: s.departure, arrival: s.arrival, fare: s.fare })));
  await ins('route_connections', c.routes.map((r) => ({ origin_id: r.originId, destination_id: r.destinationId, distance: r.distance, duration: r.duration })));
  await ins('crowd_forecasts', c.crowd.map((x) => ({ location_id: x.locationId, from_min: x.fromMin, to_min: x.toMin, level: x.level })));
  await ins('weather_conditions', c.weather.map((w) => ({ city: w.city, from_min: w.fromMin, to_min: w.toMin, condition: w.condition })));
  await ins('disruption_scenarios', c.scenarios.map((s) => ({ id: s.id, name: s.name, type: s.type, params: j(s.params) })));
});
console.log(`Seeded ${c.locations.size} demo locations.`);
await db.destroy();
