/** Reads the demo catalog from PostgreSQL into the shape the engines use. Cached until restart. */
import { db } from '../core/database';
import type { Catalog } from '../models/types';

let cached: Promise<Catalog> | null = null;

async function load(): Promise<Catalog> {
  const [locations, hotels, activities, attributes, shows, restaurants, attractions, options, schedules, routes, crowd, weather, scenarios] = await Promise.all(
    ['locations', 'hotels', 'activities', 'activity_attributes', 'theatres', 'restaurants', 'attractions', 'transport_options', 'transport_schedules', 'route_connections', 'crowd_forecasts', 'weather_conditions', 'disruption_scenarios']
      .map((t) => db(t).select('*').orderBy('id')));
  if (!locations.length) throw new Error('The database has no catalog data. Run "npm run db:setup".');
  const attr = new Map(attributes.map((a) => [a.activity_id, a]));
  return {
    locations: new Map(locations.map((l) => [l.id, { id: l.id, name: l.name, kind: l.kind, city: l.city, address: l.address, lat: l.latitude, lng: l.longitude, opens: l.opens, closes: l.closes, reliability: l.reliability, popularity: l.popularity, wheelchair: l.wheelchair, isDemo: l.is_demo }])),
    hotels: hotels.map((h) => ({ id: h.id, locationId: h.location_id, roomPrice: h.room_price, capacity: h.capacity, mealInclusions: h.meal_inclusions, comfort: h.comfort, quality: h.quality })),
    activities: activities.map((a) => { const x = attr.get(a.id); return { id: a.id, locationId: a.location_id, category: a.category, price: a.price, premiumPrice: a.premium_price, duration: a.duration, quality: a.quality, intensity: x.intensity, uniqueness: x.uniqueness, groupSuitability: x.group_suitability, indoor: x.indoor, tags: x.tags }; }),
    shows: shows.map((s) => ({ id: s.id, locationId: s.location_id, movie: s.movie, showtime: s.showtime, ticketPrice: s.ticket_price, duration: s.duration, quality: s.quality })),
    restaurants: restaurants.map((r) => ({ id: r.id, locationId: r.location_id, cuisine: r.cuisine, averageCost: r.average_cost, foodTypes: r.food_types, quality: r.quality })),
    attractions: attractions.map((a) => ({ id: a.id, locationId: a.location_id, category: a.category, entryFee: a.entry_fee, duration: a.duration, quality: a.quality, uniqueness: a.uniqueness, indoor: a.indoor })),
    transportOptions: options.map((o) => ({ id: o.id, mode: o.mode, name: o.name, pricingModel: o.pricing_model, reliability: o.reliability, params: o.params })),
    schedules: schedules.map((s) => ({ id: s.id, optionId: s.option_id, originId: s.origin_id, destinationId: s.destination_id, departure: s.departure, arrival: s.arrival, fare: s.fare })),
    routes: routes.map((r) => ({ originId: r.origin_id, destinationId: r.destination_id, distance: r.distance, duration: r.duration })),
    crowd: crowd.map((c) => ({ locationId: c.location_id, fromMin: c.from_min, toMin: c.to_min, level: c.level })),
    weather: weather.map((w) => ({ city: w.city, fromMin: w.from_min, toMin: w.to_min, condition: w.condition })),
    scenarios: scenarios.map((s) => ({ id: s.id, name: s.name, type: s.type, params: s.params })),
  };
}

export const getCatalog = () => (cached ??= load().catch((e) => { cached = null; throw e; }));
